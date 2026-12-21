import { sendTransactionalEmail, escapeHtml } from '@/lib/email/resend'
import { OFFICE_EMAIL, SITE_DOMAIN, SITE_URL } from '@/lib/site-config'

/**
 * Where "something came in" notifications go. ADMIN_NOTIFY_EMAIL (set in
 * .env / Vercel) can point straight at the team inbox; without it they go to
 * info@, which Cloudflare Email Routing forwards to the same Gmail.
 */
export function adminNotifyEmail(): string {
    return process.env.ADMIN_NOTIFY_EMAIL?.trim() || `info@${SITE_DOMAIN}`
}

export type DetailRow = [label: string, value: string | null | undefined]

function rowsHtml(rows: DetailRow[]): string {
    const body = rows
        .filter(([, v]) => v != null && String(v).trim() !== '')
        .map(([label, value]) => `
          <tr>
            <td style="padding:6px 12px 6px 0;vertical-align:top;font-size:13px;color:#71717a;white-space:nowrap;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(label)}</td>
            <td style="padding:6px 0;vertical-align:top;font-size:14px;color:#18181b;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(String(value)).replace(/\n/g, '<br />')}</td>
          </tr>`)
        .join('')
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${body}</table>`
}

function rowsText(rows: DetailRow[]): string {
    return rows
        .filter(([, v]) => v != null && String(v).trim() !== '')
        .map(([label, value]) => `${label}: ${value}`)
        .join('\n')
}

function buttonHtml(label: string, href: string): string {
    return `<p style="margin:24px 0 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#8b1a2e;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px;font-weight:bold;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(label)}</a></p>`
}

function codeHtml(code: string): string {
    return `<p style="margin:20px 0;padding:16px;background-color:#f4f4f5;border-radius:8px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px;color:#18181b;font-family:'Courier New',Courier,monospace;">${escapeHtml(code)}</p>`
}

/** Subjects can contain text a visitor typed: keep them to one line. */
function oneLine(subject: string): string {
    return subject.replace(/\s+/g, ' ').trim().slice(0, 200)
}

/** Absolute link into the site (admin dashboard, invoice, preview...). */
export function siteLink(path: string): string {
    return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/**
 * Tells the team something arrived (report, ad order, payment...). Never
 * throws: a failed notification must not fail the visitor's submission,
 * which is already saved and visible in the Admin Dashboard.
 */
export async function notifyAdmin(input: {
    subject: string
    intro: string
    rows: DetailRow[]
    link?: { label: string; href: string }
    replyTo?: string | null
}): Promise<boolean> {
    try {
        await sendTransactionalEmail({
            to: adminNotifyEmail(),
            subject: oneLine(input.subject),
            replyTo: input.replyTo || undefined,
            bodyHtml: `<p style="margin:0 0 16px;">${escapeHtml(input.intro)}</p>${rowsHtml(input.rows)}${input.link ? buttonHtml(input.link.label, input.link.href) : ''}`,
            text: `${input.intro}\n\n${rowsText(input.rows)}${input.link ? `\n\n${input.link.label}: ${input.link.href}` : ''}`,
        })
        return true
    } catch (error) {
        console.error('[notify] admin notification failed:', input.subject, error)
        return false
    }
}

/** Email to a client/visitor (order received, final version ready...). Never throws. */
export async function notifyCustomer(input: {
    to: string
    subject: string
    paragraphs: string[]
    rows?: DetailRow[]
    /** One-time code, shown large under the paragraphs. */
    code?: string
    /** Small print at the end. */
    footnote?: string
    link?: { label: string; href: string }
}): Promise<boolean> {
    try {
        const paras = input.paragraphs.map((p) => `<p style="margin:0 0 14px;">${escapeHtml(p).replace(/\n/g, '<br />')}</p>`).join('')
        await sendTransactionalEmail({
            to: input.to,
            subject: oneLine(input.subject),
            replyTo: OFFICE_EMAIL,
            bodyHtml: `${paras}${input.code ? codeHtml(input.code) : ''}${input.rows?.length ? rowsHtml(input.rows) : ''}${input.link ? buttonHtml(input.link.label, input.link.href) : ''}${input.footnote ? `<p style="margin:20px 0 0;font-size:13px;color:#71717a;">${escapeHtml(input.footnote)}</p>` : ''}`,
            text: `${input.paragraphs.join('\n\n')}${input.code ? `\n\n${input.code}` : ''}${input.rows?.length ? `\n\n${rowsText(input.rows)}` : ''}${input.link ? `\n\n${input.link.label}: ${input.link.href}` : ''}${input.footnote ? `\n\n${input.footnote}` : ''}`,
        })
        return true
    } catch (error) {
        console.error('[notify] customer email failed:', input.subject, error)
        return false
    }
}

export function formatRupiah(amount: number): string {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}
