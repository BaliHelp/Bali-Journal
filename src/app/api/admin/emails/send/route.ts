import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getStaffSession } from '@/lib/auth/staff'
import { panelSenderAddresses, parseAddressList } from '@/lib/email/mailbox'
import { sendPanelEmail } from '@/lib/email/resend'

/**
 * Compose a new email, or reply to a received one (replyToId), from the Admin
 * Email panel. Sent through Resend from info@/contact@; every attempt is
 * stored as an OUTBOUND EmailMessage (SENT or FAILED) for the Sent folder.
 */
export async function POST(request: NextRequest) {
    const session = await getStaffSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => null)
    if (!body) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

    const from = String(body.from || '').trim().toLowerCase()
    if (!panelSenderAddresses().includes(from)) {
        return NextResponse.json({ error: 'Alamat pengirim tidak diizinkan' }, { status: 400 })
    }
    const to = parseAddressList(body.to)
    const cc = parseAddressList(body.cc)
    if (!to || to.length === 0) return NextResponse.json({ error: 'Alamat penerima tidak valid' }, { status: 400 })
    if (!cc) return NextResponse.json({ error: 'Alamat CC tidak valid' }, { status: 400 })

    const subject = String(body.subject || '').trim().slice(0, 300)
    const message = String(body.message || '').trim()
    if (!subject) return NextResponse.json({ error: 'Subjek wajib diisi' }, { status: 400 })
    if (!message || message.length > 20_000) return NextResponse.json({ error: 'Isi email kosong atau terlalu panjang' }, { status: 400 })

    let original: Awaited<ReturnType<typeof db.emailMessage.findUnique>> = null
    if (body.replyToId) {
        original = await db.emailMessage.findUnique({ where: { id: String(body.replyToId) } })
        if (!original || original.direction !== 'INBOUND') {
            return NextResponse.json({ error: 'Email yang dibalas tidak ditemukan' }, { status: 404 })
        }
    }

    const record = {
        direction: 'OUTBOUND',
        fromEmail: from,
        fromName: process.env.RESEND_FROM_NAME || null,
        toEmail: to.join(', '),
        ccEmail: cc.length ? cc.join(', ') : null,
        replyTo: from,
        subject,
        textBody: message,
        inReplyTo: original?.messageId || null,
        replyToMessageId: original?.id || null,
        sentBy: session.name || session.email,
    }

    try {
        const resendId = await sendPanelEmail({
            fromEmail: from,
            to,
            cc,
            subject,
            message,
            quoted: original
                ? {
                    from: original.fromName ? `${original.fromName} <${original.fromEmail}>` : original.fromEmail,
                    date: original.createdAt.toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
                    text: original.textBody || '',
                }
                : undefined,
            inReplyTo: original?.messageId || undefined,
        })

        const sent = await db.emailMessage.create({ data: { ...record, status: 'SENT', messageId: resendId } })
        if (original) await db.emailMessage.update({ where: { id: original.id }, data: { status: 'REPLIED' } })
        return NextResponse.json({ success: true, message: sent })
    } catch (error) {
        const reason = error instanceof Error ? error.message : 'Unknown error'
        console.error('Panel email send failed:', error)
        await db.emailMessage.create({ data: { ...record, status: 'FAILED', error: reason.slice(0, 1000) } }).catch(() => null)
        return NextResponse.json({ error: 'Gagal mengirim email', details: reason }, { status: 502 })
    }
}
