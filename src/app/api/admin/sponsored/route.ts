import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth/session'

export async function GET() {
    const session = await getSession()
    if (!session || (session.role !== 'ADMIN' && session.role !== 'EDITOR')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const orders = await db.sponsoredOrder.findMany({
        include: {
            advertiser: { include: { user: { select: { email: true, name: true } } } },
            invoice: true,
            article: { select: { slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
    })
    return NextResponse.json({ orders })
}
