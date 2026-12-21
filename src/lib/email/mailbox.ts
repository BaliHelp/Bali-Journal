import PostalMime, { type Address } from 'postal-mime'
import { isGibberishSubmission } from '@/lib/email/spam'

// Shared pieces of the Admin Email panel's real mailbox (EmailMessage):
// which addresses the panel may send from, and how a raw inbound message from
// the Cloudflare Email Worker becomes a row. See prisma EmailMessage.

const MAX_BODY_CHARS = 300_000

function siteMailDomain(): string {
    return (process.env.RESEND_FROM_EMAIL || 'contact@balijournal.com').split('@')[1] || 'balijournal.com'
}

/** Addresses the panel may send from - all on the Resend-verified domain, all routed back in by Cloudflare. */
export function panelSenderAddresses(): string[] {
    const domain = siteMailDomain()
    const configured = (process.env.RESEND_FROM_EMAIL || '').trim().toLowerCase()
    return Array.from(new Set([`office@${domain}`, `info@${domain}`, `contact@${domain}`, ...(configured ? [configured] : [])]))
}

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/

/** "a@x.com, B <b@y.com>" -> ["a@x.com", "b@y.com"]; null if any entry is not an address. */
export function parseAddressList(value: unknown, max = 20): string[] | null {
    if (typeof value !== 'string' || !value.trim()) return []
    const parts = value.split(/[,;]/).map((p) => p.trim()).filter(Boolean)
    const out: string[] = []
    for (const part of parts) {
        const match = part.match(/<([^>]+)>\s*$/)
        const address = (match ? match[1] : part).trim().toLowerCase()
        if (!EMAIL_RE.test(address)) return null
        out.push(address)
    }
    return out.length <= max ? Array.from(new Set(out)) : null
}

function flatten(addresses: Address[] | undefined): { name: string; address: string }[] {
    const out: { name: string; address: string }[] = []
    for (const entry of addresses || []) {
        if (entry.address) out.push({ name: entry.name, address: entry.address.toLowerCase() })
        else if (entry.group) for (const member of entry.group) out.push({ name: member.name, address: member.address.toLowerCase() })
    }
    return out
}

function clip(value: string | undefined | null): string | null {
    if (!value) return null
    return value.length > MAX_BODY_CHARS ? `${value.slice(0, MAX_BODY_CHARS)}\n\n[... dipotong - email terlalu panjang]` : value
}

export interface ParsedInbound {
    fromEmail: string
    fromName: string | null
    toEmail: string
    ccEmail: string | null
    replyTo: string | null
    subject: string
    textBody: string | null
    htmlBody: string | null
    messageId: string | null
    inReplyTo: string | null
    attachmentCount: number
    status: 'UNREAD' | 'SPAM'
}

/**
 * Parses a raw RFC 5322 message. The envelope sender/recipient (from the
 * Worker's headers) fill in for missing From/To headers. `truncated` means the
 * Worker sent only the headers because the whole message was too large for a
 * serverless request body (attachments) - the full mail is still in Gmail.
 */
export async function parseInboundEmail(
    raw: ArrayBuffer,
    envelope: { from: string | null; to: string | null; truncated: boolean }
): Promise<ParsedInbound> {
    const email = await PostalMime.parse(raw)
    const from = flatten(email.from ? [email.from] : undefined)[0]
    const to = flatten(email.to)
    const cc = flatten(email.cc)
    const replyTo = flatten(email.replyTo)[0]

    const subject = (email.subject || '').trim().slice(0, 500) || '(tanpa subjek)'
    let textBody = clip(email.text)
    if (envelope.truncated) {
        textBody = `${textBody ? `${textBody}\n\n` : ''}[Email ini terlalu besar untuk panel (biasanya karena lampiran). Isi lengkapnya ada di Gmail.]`
    }

    return {
        fromEmail: from?.address || (envelope.from || 'unknown').toLowerCase(),
        fromName: from?.name || null,
        toEmail: to.map((t) => t.address).join(', ') || (envelope.to || '').toLowerCase(),
        ccEmail: cc.length ? cc.map((c) => c.address).join(', ') : null,
        replyTo: replyTo?.address || null,
        subject,
        textBody,
        htmlBody: clip(email.html),
        messageId: email.messageId ? email.messageId.slice(0, 500) : null,
        inReplyTo: email.inReplyTo ? email.inReplyTo.slice(0, 500) : null,
        attachmentCount: email.attachments.filter((a) => a.disposition !== 'inline').length,
        status: isGibberishSubmission({ subject, message: email.text?.trim() }) ? 'SPAM' : 'UNREAD',
    }
}
