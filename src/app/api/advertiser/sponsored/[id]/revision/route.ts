import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireAdvertiser } from '@/lib/ads/auth'
import { notifyAdmin, siteLink } from '@/lib/notify'

const schema = z.object({ notes: z.string().trim().min(5, 'Please tell us what to change').max(5000) })

/** The client asks for changes to the final version before paying. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const ctx = await requireAdvertiser()
    if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })

    const { id } = await params
    const order = await db.sponsoredOrder.findUnique({ where: { id }, include: { invoice: true } })
    if (!order || order.advertiserId !== ctx.advertiser.id) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }
    if (order.status !== 'FINAL_SENT' || order.invoice?.status === 'PAID' || order.invoice?.status === 'VERIFYING') {
        return NextResponse.json({ error: 'Changes can only be requested on a final version that is not paid yet.' }, { status: 400 })
    }

    const claimed = await db.sponsoredOrder.updateMany({
        where: { id, status: 'FINAL_SENT' },
        data: { status: 'REVISION_REQUESTED', revisionNotes: parsed.data.notes },
    })
    if (claimed.count === 0) {
        return NextResponse.json({ error: 'This order was just paid, so it can no longer be changed here.' }, { status: 409 })
    }
    await notifyAdmin({
        subject: `Revision requested: ${order.orderNumber}`,
        intro: 'The client asked for changes to the final version.',
        rows: [
            ['Order', order.orderNumber],
            ['Client', ctx.advertiser.companyName],
            ['Title', order.finalTitle || order.title],
            ['Requested changes', parsed.data.notes],
        ],
        link: { label: 'Open in Admin Dashboard', href: siteLink('/admin?tab=sponsored') },
        replyTo: ctx.user.email,
    })
    return NextResponse.json({ ok: true })
}
