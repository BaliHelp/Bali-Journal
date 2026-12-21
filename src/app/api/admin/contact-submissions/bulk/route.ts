import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getStaffSession } from '@/lib/auth/staff'

const STATUS_FOR: Record<string, string> = { read: 'READ', unread: 'UNREAD', archive: 'ARCHIVED', spam: 'SPAM', inbox: 'READ' }

/** Bulk actions on Contact Form submissions - same actions as /api/admin/emails/bulk. */
export async function POST(request: NextRequest) {
    const session = await getStaffSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { ids, action } = await request.json().catch(() => ({ ids: null, action: null }))
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 || !ids.every((id) => typeof id === 'string')) {
        return NextResponse.json({ error: 'Invalid ids' }, { status: 400 })
    }

    if (action === 'delete') {
        if (session.role !== 'ADMIN') return NextResponse.json({ error: 'Only an admin can delete messages' }, { status: 403 })
        const result = await db.contactSubmission.deleteMany({ where: { id: { in: ids } } })
        return NextResponse.json({ success: true, count: result.count })
    }

    const status = STATUS_FOR[action]
    if (!status) return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    const result = await db.contactSubmission.updateMany({ where: { id: { in: ids } }, data: { status } })
    return NextResponse.json({ success: true, count: result.count })
}
