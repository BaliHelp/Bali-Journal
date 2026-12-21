import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { DOKU_NOTIFY_PATH, verifyNotification } from '@/lib/payments/doku'
import { markInvoicePaid } from '@/lib/payments/mark-paid'
import { formatRupiah, notifyAdmin, siteLink } from '@/lib/notify'

// DOKU HTTP Notification. Set this URL in DOKU Back Office:
//   https://www.balijournal.com/api/payments/doku/notify
// DOKU signs the request (see src/lib/payments/doku.ts) and retries until it
// gets a 2xx, so anything we cannot act on still answers 200 once verified.
export async function POST(req: NextRequest) {
    const rawBody = await req.text()
    if (!verifyNotification(req.headers, rawBody, DOKU_NOTIFY_PATH)) {
        console.warn('[doku] notification with invalid signature refused')
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    let payload: { order?: { invoice_number?: string; amount?: number | string }; transaction?: { status?: string } }
    try {
        payload = JSON.parse(rawBody)
    } catch {
        return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    }

    const dokuInvoiceNumber = payload.order?.invoice_number
    const status = payload.transaction?.status?.toUpperCase()
    const amount = Number(payload.order?.amount)
    if (!dokuInvoiceNumber) return NextResponse.json({ ok: true, ignored: 'no invoice number' })

    const invoice = await db.invoice.findUnique({ where: { dokuInvoiceNumber } })
    if (!invoice) {
        // e.g. an older checkout page of an invoice whose amount was changed since.
        console.warn('[doku] notification for unknown invoice', dokuInvoiceNumber, status)
        if (status === 'SUCCESS') {
            await notifyAdmin({
                subject: `Check payment: DOKU payment for unknown invoice ${dokuInvoiceNumber}`,
                intro: 'DOKU reported a successful payment that does not match any current invoice. Nothing was marked paid. Check it in DOKU Back Office.',
                rows: [['DOKU invoice number', dokuInvoiceNumber], ['Paid amount', String(payload.order?.amount ?? '-')]],
            })
        }
        return NextResponse.json({ ok: true, ignored: 'unknown invoice' })
    }
    if (status !== 'SUCCESS') return NextResponse.json({ ok: true, status })

    if (!Number.isFinite(amount) || amount !== invoice.amount) {
        // Paid amount differs from the invoice: record nothing, tell the team.
        console.error('[doku] amount mismatch for', dokuInvoiceNumber, 'expected', invoice.amount, 'got', payload.order?.amount)
        await notifyAdmin({
            subject: `Check payment: amount mismatch on ${invoice.invoiceNumber}`,
            intro: 'DOKU reported a successful payment, but the amount differs from the invoice. The invoice was NOT marked paid. Check it in DOKU Back Office.',
            rows: [
                ['Invoice', invoice.invoiceNumber],
                ['DOKU invoice number', dokuInvoiceNumber],
                ['Invoice amount', formatRupiah(invoice.amount)],
                ['Paid amount', String(payload.order?.amount ?? '-')],
            ],
            link: { label: 'Open Admin Dashboard', href: siteLink('/admin?tab=invoices') },
        })
        return NextResponse.json({ ok: true, ignored: 'amount mismatch' })
    }

    try {
        await markInvoicePaid(invoice.id, 'DOKU')
    } catch (error) {
        // 500 makes DOKU retry later (30 min, 6 h, 12 h).
        console.error('[doku] mark paid failed:', error)
        return NextResponse.json({ error: 'Temporary failure' }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
}
