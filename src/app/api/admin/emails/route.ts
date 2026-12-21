import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getStaffSession } from '@/lib/auth/staff'
import { panelSenderAddresses } from '@/lib/email/mailbox'

/** Admin Email panel: the real mailbox (inbound + sent), newest first, without full bodies. */
export async function GET() {
    if (!(await getStaffSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const rows = await db.emailMessage.findMany({
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
            id: true, direction: true, status: true, fromEmail: true, fromName: true, toEmail: true,
            ccEmail: true, subject: true, textBody: true, attachmentCount: true, sentBy: true, error: true, createdAt: true,
        },
    })

    const messages = rows.map(({ textBody, ...row }) => ({ ...row, preview: (textBody || '').replace(/\s+/g, ' ').trim().slice(0, 160) }))

    return NextResponse.json({
        messages,
        senders: panelSenderAddresses(),
        inboundConfigured: !!process.env.INBOUND_EMAIL_SECRET,
    })
}
