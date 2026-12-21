import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getStaffSession } from '@/lib/auth/staff'

const INBOUND_STATUSES = ['UNREAD', 'READ', 'REPLIED', 'ARCHIVED', 'SPAM']

/** Full message; opening an unread inbound one marks it READ. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    if (!(await getStaffSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { id } = await params

    let message = await db.emailMessage.findUnique({ where: { id } })
    if (!message) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    if (message.direction === 'INBOUND' && message.status === 'UNREAD') {
        message = await db.emailMessage.update({ where: { id }, data: { status: 'READ' } })
    }
    return NextResponse.json({ message })
}

/** Move an inbound message: READ/UNREAD, ARCHIVED, SPAM (and back). */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    if (!(await getStaffSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { id } = await params
    const { status } = await request.json().catch(() => ({ status: null }))
    if (!INBOUND_STATUSES.includes(status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 })

    const message = await db.emailMessage.findUnique({ where: { id }, select: { direction: true } })
    if (!message) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    if (message.direction !== 'INBOUND') return NextResponse.json({ error: 'Only received mail can be moved' }, { status: 400 })

    const updated = await db.emailMessage.update({ where: { id }, data: { status } })
    return NextResponse.json({ message: updated })
}

/** Permanent delete - ADMIN only. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getStaffSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (session.role !== 'ADMIN') return NextResponse.json({ error: 'Only an admin can delete mail' }, { status: 403 })
    const { id } = await params
    await db.emailMessage.deleteMany({ where: { id } })
    return NextResponse.json({ success: true })
}
