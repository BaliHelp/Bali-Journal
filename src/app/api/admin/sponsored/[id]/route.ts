import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth/session'
import { generateInvoiceNumber } from '@/lib/ads/invoice'
import { formatRupiah, notifyCustomer, siteLink } from '@/lib/notify'
import { SPONSORED_LABELS, isAllowedImageUrl, type SponsoredTypeValue } from '@/lib/sponsored/content'
import { getSponsoredPackages } from '@/lib/sponsored/packages'
import { publishSponsoredOrder, uniqueSponsoredSlug } from '@/lib/sponsored/workflow'

// Staff workflow for one sponsored order:
//   approve / reject       internal verification of the client's brief
//   saveDraft              editor writes the final version
//   sendFinal              final version + invoice go to the client
//   publish                publish now (paid orders only; otherwise automatic)
//   cancel                 stop the order (an unpaid invoice can no longer be paid)

const CATEGORIES = ['TOURISM', 'GOVERNMENT', 'INVESTMENT', 'INCIDENTS', 'LOCAL', 'JOBS', 'OPINION'] as const

const draftFields = z.object({
    finalTitle: z.string().trim().max(200).optional(),
    finalExcerpt: z.string().trim().max(400).optional(),
    finalContent: z.string().max(50000).optional(),
    finalImageUrl: z
        .string()
        .trim()
        .max(1000)
        .refine((u) => u === '' || isAllowedImageUrl(u), 'Upload the image with the Upload button (links from other websites are not allowed)')
        .optional(),
    finalSlug: z.string().trim().max(100).optional(),
    category: z.enum(CATEGORIES).optional(),
    desiredPublishDate: z
        .string()
        .nullable()
        .optional()
        .refine((v) => !v || !isNaN(new Date(v).getTime()), 'Invalid publish date'),
})

const actionSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('approve'), reviewNotes: z.string().trim().max(5000).optional() }),
    z.object({ action: z.literal('reject'), rejectionReason: z.string().trim().min(5, 'Give the client a reason').max(2000) }),
    draftFields.extend({ action: z.literal('saveDraft') }),
    draftFields.extend({ action: z.literal('sendFinal'), amount: z.number().int().positive().max(1_000_000_000).optional() }),
    z.object({ action: z.literal('publish') }),
    z.object({ action: z.literal('cancel'), reason: z.string().trim().max(2000).optional() }),
])

type DraftInput = z.infer<typeof draftFields>

function draftData(input: DraftInput) {
    return {
        ...(input.finalTitle !== undefined ? { finalTitle: input.finalTitle || null } : {}),
        ...(input.finalExcerpt !== undefined ? { finalExcerpt: input.finalExcerpt || null } : {}),
        ...(input.finalContent !== undefined ? { finalContent: input.finalContent.trim() || null } : {}),
        ...(input.finalImageUrl !== undefined ? { finalImageUrl: input.finalImageUrl || null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.desiredPublishDate !== undefined
            ? { desiredPublishDate: input.desiredPublishDate ? new Date(input.desiredPublishDate) : null }
            : {}),
    }
}

const EDITABLE = ['IN_PRODUCTION', 'REVISION_REQUESTED', 'FINAL_SENT', 'PAID'] as const

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getSession()
    if (!session || (session.role !== 'ADMIN' && session.role !== 'EDITOR')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = actionSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    const input = parsed.data

    const { id } = await params
    const order = await db.sponsoredOrder.findUnique({
        where: { id },
        include: { invoice: true, advertiser: { include: { user: { select: { email: true, name: true } } } } },
    })
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    const label = SPONSORED_LABELS[order.type as SponsoredTypeValue]
    const clientName = order.advertiser.user.name || order.advertiser.companyName
    const clientEmail = order.advertiser.user.email

    try {
        switch (input.action) {
            case 'approve': {
                if (order.status !== 'SUBMITTED') return conflict('Only a new brief can be approved.')
                const updated = await db.sponsoredOrder.update({
                    where: { id },
                    data: {
                        status: 'IN_PRODUCTION',
                        reviewNotes: input.reviewNotes || null,
                        reviewedBy: session.id,
                        reviewedAt: new Date(),
                        rejectionReason: null,
                    },
                })
                await notifyCustomer({
                    to: clientEmail,
                    subject: `Your brief passed verification (${order.orderNumber})`,
                    paragraphs: [
                        `Hi ${clientName},`,
                        `Your ${label.toLowerCase()} brief "${order.title}" passed our internal verification. An editor is now preparing the final version. We will email it to you with the invoice.`,
                    ],
                    link: { label: 'Track your order', href: siteLink('/advertiser') },
                })
                return NextResponse.json({ order: updated })
            }

            case 'reject': {
                if (order.status !== 'SUBMITTED' && order.status !== 'IN_PRODUCTION') {
                    return conflict('Only a brief that is not yet sent as final can be rejected. Use cancel instead.')
                }
                const updated = await db.sponsoredOrder.update({
                    where: { id },
                    data: { status: 'REJECTED', rejectionReason: input.rejectionReason, reviewedBy: session.id, reviewedAt: new Date() },
                })
                await notifyCustomer({
                    to: clientEmail,
                    subject: `About your brief ${order.orderNumber}`,
                    paragraphs: [
                        `Hi ${clientName},`,
                        `Thank you for your interest. After review, we cannot publish "${order.title}" on Bali Journal. Nothing has been charged.`,
                    ],
                    rows: [['Reason', input.rejectionReason]],
                })
                return NextResponse.json({ order: updated })
            }

            case 'saveDraft': {
                if (!(EDITABLE as readonly string[]).includes(order.status)) return conflict('This order can no longer be edited here.')
                const slug = await resolveSlug(order, input)
                const updated = await db.sponsoredOrder.update({
                    where: { id },
                    data: { ...draftData(input), ...(slug ? { finalSlug: slug } : {}) },
                })
                return NextResponse.json({ order: updated })
            }

            case 'sendFinal': {
                if (!['IN_PRODUCTION', 'REVISION_REQUESTED', 'FINAL_SENT'].includes(order.status)) {
                    return conflict('The final version can be sent after verification and before payment.')
                }
                if (order.invoice?.status === 'PAID' || order.invoice?.status === 'VERIFYING') {
                    return conflict('The invoice is already paid or being verified.')
                }
                const merged = { ...order, ...draftData(input) }
                if (!merged.finalTitle || !merged.finalContent) {
                    return NextResponse.json({ error: 'Write the final title and content first.' }, { status: 400 })
                }
                const pkg = (await getSponsoredPackages()).find((p) => p.type === order.type)
                const amount = input.amount ?? pkg?.price ?? null
                if (!amount || amount <= 0) {
                    return NextResponse.json({ error: 'Set a price: fill in the amount or set the package price.' }, { status: 400 })
                }
                const slug = (await resolveSlug(order, input)) || order.finalSlug!
                const now = new Date()

                const sent = await db.$transaction(async (tx) => {
                    if (order.invoice) {
                        // Claimed first: a payment that arrived meanwhile must not be reset to UNPAID.
                        const reopened = await tx.invoice.updateMany({
                            where: { id: order.invoice.id, status: { in: ['UNPAID', 'REJECTED'] } },
                            data: {
                                amount,
                                status: 'UNPAID',
                                rejectionReason: null,
                                // A new amount needs a new DOKU checkout page.
                                ...(order.invoice.amount !== amount ? { dokuPaymentUrl: null, dokuExpiresAt: null } : {}),
                            },
                        })
                        if (reopened.count === 0) return null
                    }
                    const updated = await tx.sponsoredOrder.update({
                        where: { id },
                        data: {
                            ...draftData(input),
                            finalSlug: slug,
                            status: 'FINAL_SENT',
                            finalSentAt: now,
                            finalSentBy: session.id,
                        },
                    })
                    const invoice = order.invoice
                        ? await tx.invoice.findUniqueOrThrow({ where: { id: order.invoice.id } })
                        : await tx.invoice.create({
                              data: {
                                  invoiceNumber: generateInvoiceNumber(),
                                  advertiserId: order.advertiserId,
                                  sponsoredOrderId: order.id,
                                  amount,
                              },
                          })
                    return { updated, invoice }
                })
                if (!sent) return conflict('The invoice is already paid or being verified.')
                const { updated, invoice } = sent

                await notifyCustomer({
                    to: clientEmail,
                    subject: `Final version ready: ${merged.finalTitle} (${order.orderNumber})`,
                    paragraphs: [
                        `Hi ${clientName},`,
                        `The final version of your ${label.toLowerCase()} is ready for your review. Please read it on the preview page.`,
                        'If it is correct, pay the invoice online or by bank transfer and it will be published' +
                            (updated.desiredPublishDate && updated.desiredPublishDate > now
                                ? ` on ${updated.desiredPublishDate.toISOString().slice(0, 10)}.`
                                : ' as soon as the payment is confirmed.'),
                        'If something needs to change, use "Request changes" on your advertiser dashboard before paying.',
                    ],
                    rows: [
                        ['Order', order.orderNumber],
                        ['Preview', siteLink(`/sponsored/preview/${order.id}`)],
                        ['Invoice', `${invoice.invoiceNumber} - ${formatRupiah(invoice.amount)}`],
                    ],
                    link: { label: 'View invoice and pay', href: siteLink(`/invoice/${invoice.id}`) },
                })
                return NextResponse.json({ order: updated, invoice })
            }

            case 'publish': {
                const result = await publishSponsoredOrder(id, { ignoreSchedule: true })
                if (!result.published) {
                    const messages: Record<string, string> = {
                        not_paid: 'The invoice is not paid yet.',
                        no_final_version: 'There is no final version to publish.',
                        already_published: 'Already published.',
                        no_author: 'No staff account found to publish under.',
                        not_found: 'Order not found.',
                    }
                    return conflict(messages[result.reason] || 'Cannot publish.')
                }
                return NextResponse.json({ published: result.path })
            }

            case 'cancel': {
                if (order.status === 'PUBLISHED') return conflict('A published order cannot be cancelled here. Unpublish the article instead.')
                if (order.invoice?.status === 'PAID') return conflict('This order is paid. Refund it in DOKU / by transfer first.')
                const updated = await db.$transaction(async (tx) => {
                    if (order.invoice) {
                        const closed = await tx.invoice.updateMany({
                            where: { id: order.invoice.id, status: { not: 'PAID' } },
                            data: { status: 'REJECTED', rejectionReason: 'Order cancelled', dokuPaymentUrl: null, dokuExpiresAt: null },
                        })
                        if (closed.count === 0) return null
                    }
                    return tx.sponsoredOrder.update({
                        where: { id },
                        data: { status: 'CANCELLED', rejectionReason: input.reason || order.rejectionReason },
                    })
                })
                if (!updated) return conflict('This order was just paid. Refund it in DOKU / by transfer first.')
                return NextResponse.json({ order: updated })
            }
        }
    } catch (error) {
        console.error('Sponsored order action failed:', input.action, error)
        return NextResponse.json({ error: 'Action failed' }, { status: 500 })
    }
}

function conflict(message: string) {
    return NextResponse.json({ error: message }, { status: 409 })
}

/** Keeps the slug stable once set; a new one only when asked or still missing. */
async function resolveSlug(
    order: { id: string; finalSlug: string | null; title: string; finalTitle: string | null },
    input: DraftInput,
): Promise<string | null> {
    if (input.finalSlug && input.finalSlug !== order.finalSlug) return uniqueSponsoredSlug(input.finalSlug, order.id)
    if (order.finalSlug) return null
    const base = input.finalTitle || order.finalTitle || order.title
    return uniqueSponsoredSlug(base, order.id)
}
