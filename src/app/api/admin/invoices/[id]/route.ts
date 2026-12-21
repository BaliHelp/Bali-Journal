import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth/session'
import { markInvoicePaid } from '@/lib/payments/mark-paid'
import { notifyCustomer, siteLink } from '@/lib/notify'

async function requireAdmin() {
    const session = await getSession()
    return session && session.role === 'ADMIN' ? session : null
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    if (!(await requireAdmin())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    try {
        const { id } = await params
        const body = await req.json()

        if (body.status !== 'PAID' && body.status !== 'REJECTED') {
            return NextResponse.json({ error: 'status must be PAID or REJECTED' }, { status: 400 })
        }

        const invoice = await db.invoice.findUnique({
            where: { id },
            include: { advertiser: { include: { user: { select: { email: true, name: true } } } } },
        })
        if (!invoice) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
        }

        if (body.status === 'PAID') {
            // Activates the ad or publishes the sponsored content, and emails both sides.
            const result = await markInvoicePaid(id, 'BANK_TRANSFER')
            const updated = await db.invoice.findUnique({ where: { id } })
            return NextResponse.json({ invoice: updated, alreadyPaid: result.alreadyPaid ?? false, published: result.published ?? null })
        }

        if (invoice.status === 'PAID') {
            return NextResponse.json({ error: 'Invoice sudah lunas' }, { status: 409 })
        }
        const reason = typeof body.rejectionReason === 'string' && body.rejectionReason.trim() ? body.rejectionReason.trim() : 'Bukti transfer tidak valid'
        const rejected = await db.invoice.updateMany({
            where: { id, status: { not: 'PAID' } },
            data: { status: 'REJECTED', rejectionReason: reason },
        })
        if (rejected.count === 0) {
            return NextResponse.json({ error: 'Invoice sudah lunas' }, { status: 409 })
        }
        const updated = await db.invoice.findUnique({ where: { id } })
        await notifyCustomer({
            to: invoice.advertiser.user.email,
            subject: `Payment proof not accepted - ${invoice.invoiceNumber}`,
            paragraphs: [
                `Hi ${invoice.advertiser.user.name || invoice.advertiser.companyName},`,
                'We could not verify the payment proof for this invoice. Please upload a new proof or pay online from the invoice page.',
            ],
            rows: [['Invoice', invoice.invoiceNumber], ['Reason', reason]],
            link: { label: 'Open invoice', href: siteLink(`/invoice/${invoice.id}`) },
        })

        return NextResponse.json({ invoice: updated })
    } catch (error) {
        console.error('Update invoice error:', error)
        return NextResponse.json({ error: 'Failed to update invoice' }, { status: 500 })
    }
}
