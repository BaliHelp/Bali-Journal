import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isRateLimited } from '@/lib/auth/form-guard'
import { getSession } from '@/lib/auth/session'
import { canPayWithDoku, createCheckout, isCheckoutForCurrentEnvironment, nextDokuInvoiceNumber } from '@/lib/payments/doku'
import { siteLink } from '@/lib/notify'
import { notPayableReason } from '@/lib/payments/payable'

// Starts (or reuses) a DOKU Checkout page for an invoice. Public by invoice
// UUID, like the invoice page itself: whoever has the invoice link may pay it.
// In sandbox mode only staff may (see canPayWithDoku).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    if (!canPayWithDoku((await getSession())?.role)) {
        return NextResponse.json({ error: 'Online payment is not available yet. Please use bank transfer.' }, { status: 503 })
    }
    if (isRateLimited(req, 'doku-checkout', 10, 10 * 60 * 1000)) {
        return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 })
    }

    const { id } = await params
    const invoice = await db.invoice.findUnique({
        where: { id },
        include: { advertiser: { include: { user: { select: { email: true, name: true } } } } },
    })
    if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
    const blocked = await notPayableReason(invoice)
    if (blocked) return NextResponse.json({ error: blocked }, { status: 409 })

    // Reuse a checkout that is still valid for at least a few minutes.
    if (
        invoice.dokuPaymentUrl &&
        isCheckoutForCurrentEnvironment(invoice.dokuPaymentUrl) &&
        invoice.dokuExpiresAt &&
        invoice.dokuExpiresAt.getTime() > Date.now() + 5 * 60 * 1000
    ) {
        return NextResponse.json({ url: invoice.dokuPaymentUrl })
    }

    const dokuInvoiceNumber = nextDokuInvoiceNumber(invoice.invoiceNumber, invoice.dokuInvoiceNumber)
    try {
        const checkout = await createCheckout({
            dokuInvoiceNumber,
            amount: invoice.amount,
            customer: {
                name: invoice.advertiser.companyName || invoice.advertiser.user.name || 'Customer',
                email: invoice.advertiser.user.email,
                phone: invoice.advertiser.phone,
            },
            callbackUrl: siteLink(`/invoice/${invoice.id}?payment=return`),
        })
        await db.invoice.update({
            where: { id: invoice.id },
            data: { dokuInvoiceNumber, dokuPaymentUrl: checkout.url, dokuExpiresAt: checkout.expiresAt },
        })
        return NextResponse.json({ url: checkout.url })
    } catch (error) {
        console.error('[doku] create checkout failed:', error)
        return NextResponse.json({ error: 'Could not start online payment. Please try again or use bank transfer.' }, { status: 502 })
    }
}
