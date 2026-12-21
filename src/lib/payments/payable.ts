import { db } from '@/lib/db'

/**
 * Why an invoice cannot be paid right now, or null if it can. A sponsored
 * order that was cancelled or rejected keeps its unpaid invoice for the
 * record, but it must not take money any more. While requested changes are
 * being made, paying would publish the old version.
 */
export async function notPayableReason(invoice: { status: string; sponsoredOrderId: string | null }): Promise<string | null> {
    if (invoice.status === 'PAID') return 'This invoice is already paid.'
    if (invoice.status === 'VERIFYING') return 'A bank transfer proof is being verified for this invoice.'
    if (invoice.sponsoredOrderId) {
        const order = await db.sponsoredOrder.findUnique({ where: { id: invoice.sponsoredOrderId }, select: { status: true } })
        if (!order || order.status === 'CANCELLED' || order.status === 'REJECTED') return 'This order was cancelled.'
        if (order.status === 'REVISION_REQUESTED') return 'The final version is being revised. You can pay when the new version is sent.'
    }
    return null
}
