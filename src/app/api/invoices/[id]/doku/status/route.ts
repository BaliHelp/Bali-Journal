import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isRateLimited } from '@/lib/auth/form-guard'
import { checkStatus, isDokuConfigured } from '@/lib/payments/doku'
import { markInvoicePaid } from '@/lib/payments/mark-paid'

// Called by the invoice page when the customer comes back from DOKU. The
// notification webhook is the main path; this asks DOKU directly in case the
// notification is late, so the customer sees "paid" straight away.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    if (isRateLimited(req, 'doku-status', 30, 10 * 60 * 1000)) {
        return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
    }
    const { id } = await params
    const invoice = await db.invoice.findUnique({ where: { id } })
    if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
    if (invoice.status === 'PAID') return NextResponse.json({ status: 'PAID' })
    if (!isDokuConfigured() || !invoice.dokuInvoiceNumber) return NextResponse.json({ status: invoice.status })

    try {
        const doku = await checkStatus(invoice.dokuInvoiceNumber)
        // A missing or different amount is left to the notification, which alerts the team.
        if (doku.status === 'SUCCESS' && doku.amount === invoice.amount) {
            await markInvoicePaid(invoice.id, 'DOKU')
            return NextResponse.json({ status: 'PAID' })
        }
        return NextResponse.json({ status: invoice.status, doku: doku.status })
    } catch (error) {
        console.error('[doku] status check failed:', error)
        return NextResponse.json({ status: invoice.status })
    }
}
