import { db } from '@/lib/db'
import { formatRupiah, notifyAdmin, notifyCustomer, siteLink } from '@/lib/notify'
import { publishSponsoredOrder } from '@/lib/sponsored/workflow'
import { SPONSORED_LABELS, type SponsoredTypeValue } from '@/lib/sponsored/content'

export type PaymentMethod = 'DOKU' | 'BANK_TRANSFER'

/**
 * The one place an invoice becomes PAID, whether an admin verified a bank
 * transfer or DOKU reported a successful payment. Idempotent: DOKU retries
 * notifications, and a second call returns { alreadyPaid: true } without
 * sending email again.
 *
 * Banner ad: the ad goes live. Sponsored content: the order moves to PAID
 * and is published (now, or on its desired date via the cron).
 */
export async function markInvoicePaid(invoiceId: string, method: PaymentMethod): Promise<{ ok: boolean; alreadyPaid?: boolean; published?: string | null }> {
    const result = await db.$transaction(async (tx) => {
        const claimed = await tx.invoice.updateMany({
            where: { id: invoiceId, status: { not: 'PAID' } },
            data: { status: 'PAID', paidAt: new Date(), paymentMethod: method, rejectionReason: null },
        })
        if (claimed.count === 0) return { alreadyPaid: true as const }

        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } })
        if (invoice.adId) {
            await tx.ad.update({ where: { id: invoice.adId }, data: { isActive: true } })
        }
        if (invoice.sponsoredOrderId) {
            await tx.sponsoredOrder.updateMany({
                where: { id: invoice.sponsoredOrderId, status: { in: ['FINAL_SENT', 'REVISION_REQUESTED'] } },
                data: { status: 'PAID' },
            })
        }
        return { alreadyPaid: false as const }
    })
    if (result.alreadyPaid) return { ok: true, alreadyPaid: true }

    const invoice = await db.invoice.findUnique({
        where: { id: invoiceId },
        include: {
            advertiser: { include: { user: { select: { email: true, name: true } } } },
            ad: { include: { slot: true } },
            sponsoredOrder: true,
        },
    })
    if (!invoice) return { ok: true }

    const item = invoice.ad
        ? `Banner ad - ${invoice.ad.slot.name}`
        : invoice.sponsoredOrder
          ? `${SPONSORED_LABELS[invoice.sponsoredOrder.type as SponsoredTypeValue]} - ${invoice.sponsoredOrder.finalTitle || invoice.sponsoredOrder.title}`
          : 'Invoice'
    const methodLabel = method === 'DOKU' ? 'DOKU (online)' : 'Bank transfer'

    // The client paid on a page that was already open when the order was cancelled.
    if (invoice.sponsoredOrder && ['CANCELLED', 'REJECTED'].includes(invoice.sponsoredOrder.status)) {
        await notifyAdmin({
            subject: `Refund needed: ${invoice.invoiceNumber} was paid after the order was cancelled`,
            intro: 'A payment arrived for a cancelled order. Nothing is published. Refund the client in DOKU Back Office or by transfer.',
            rows: [
                ['Invoice', invoice.invoiceNumber],
                ['Order', invoice.sponsoredOrder.orderNumber],
                ['Client', `${invoice.advertiser.companyName} / ${invoice.advertiser.user.email}`],
                ['Amount', formatRupiah(invoice.amount)],
                ['Method', methodLabel],
            ],
            link: { label: 'Open Admin Dashboard', href: siteLink('/admin?tab=invoices') },
        })
        return { ok: true, published: null }
    }

    await Promise.all([
        notifyAdmin({
            subject: `Payment received: ${invoice.invoiceNumber} (${formatRupiah(invoice.amount)})`,
            intro: method === 'DOKU' ? 'DOKU confirmed a successful payment.' : 'An invoice was marked as paid after transfer verification.',
            rows: [
                ['Invoice', invoice.invoiceNumber],
                ['Client', invoice.advertiser.companyName],
                ['Item', item],
                ['Amount', formatRupiah(invoice.amount)],
                ['Method', methodLabel],
            ],
            link: { label: 'Open Admin Dashboard', href: siteLink('/admin?tab=invoices') },
        }),
        notifyCustomer({
            to: invoice.advertiser.user.email,
            subject: `Payment received - ${invoice.invoiceNumber}`,
            paragraphs: [
                `Hi ${invoice.advertiser.user.name || invoice.advertiser.companyName},`,
                invoice.ad
                    ? 'We received your payment. Your banner ad is now active for the booked period.'
                    : 'We received your payment. Your content will be published on the agreed date and we will email you the link.',
            ],
            rows: [['Invoice', invoice.invoiceNumber], ['Item', item], ['Amount', formatRupiah(invoice.amount)], ['Method', methodLabel]],
            link: { label: 'View invoice', href: siteLink(`/invoice/${invoice.id}`) },
        }),
    ])

    let published: string | null = null
    if (invoice.sponsoredOrderId) {
        try {
            const outcome = await publishSponsoredOrder(invoice.sponsoredOrderId)
            if (outcome.published) published = outcome.path
        } catch (error) {
            // The cron retries every 10 minutes; the payment itself is recorded.
            console.error('[payments] publish after payment failed:', error)
        }
    }
    return { ok: true, published }
}
