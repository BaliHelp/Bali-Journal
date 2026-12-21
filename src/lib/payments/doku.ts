import crypto from 'crypto'

// DOKU Checkout (non-SNAP), https://developers.doku.com
//
// Only two secrets: DOKU_CLIENT_ID and DOKU_SECRET_KEY (Back Office ->
// Settings -> API Keys). DOKU_ENV picks sandbox or production. Without keys
// the invoice page simply shows bank transfer only.
//
// Every request and notification is signed:
//   Signature = "HMACSHA256=" + base64(HMAC-SHA256(secret, stringToSign))
//   stringToSign = lines joined by "\n", no trailing newline:
//     Client-Id:<id>
//     Request-Id:<unique id>
//     Request-Timestamp:<ISO8601 UTC, e.g. 2026-12-21T08:45:42Z>
//     Request-Target:<path, e.g. /checkout/v1/payment>
//     Digest:<base64(sha256(body))>      (only when there is a body)

export const DOKU_NOTIFY_PATH = '/api/payments/doku/notify'

const BASE_URLS = {
    sandbox: 'https://api-sandbox.doku.com',
    production: 'https://api.doku.com',
} as const

function config() {
    const clientId = process.env.DOKU_CLIENT_ID?.trim() || ''
    const secretKey = process.env.DOKU_SECRET_KEY?.trim() || ''
    const env: keyof typeof BASE_URLS = process.env.DOKU_ENV?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox'
    return { clientId, secretKey, env, baseUrl: BASE_URLS[env] }
}

export function isDokuConfigured(): boolean {
    const { clientId, secretKey } = config()
    return Boolean(clientId && secretKey)
}

export function dokuEnvironment(): 'sandbox' | 'production' {
    return config().env
}

/**
 * Who may pay with DOKU. In sandbox mode payments are simulated, yet a
 * successful one still marks the invoice paid and publishes the order, so on
 * the live site only staff may use it. Clients get it in production mode.
 */
export function canPayWithDoku(role: string | null | undefined): boolean {
    if (!isDokuConfigured()) return false
    return dokuEnvironment() === 'production' || role === 'ADMIN' || role === 'EDITOR'
}

/** False for a page created before DOKU_ENV was switched; it must not be reused. */
export function isCheckoutForCurrentEnvironment(url: string): boolean {
    try {
        return new URL(url).hostname.includes('sandbox') === (dokuEnvironment() === 'sandbox')
    } catch {
        return false
    }
}

export function bodyDigest(body: string): string {
    return crypto.createHash('sha256').update(body, 'utf8').digest('base64')
}

export function dokuSignature(
    parts: { clientId: string; requestId: string; timestamp: string; target: string; digest?: string },
    secretKey: string,
): string {
    const lines = [
        `Client-Id:${parts.clientId}`,
        `Request-Id:${parts.requestId}`,
        `Request-Timestamp:${parts.timestamp}`,
        `Request-Target:${parts.target}`,
    ]
    if (parts.digest) lines.push(`Digest:${parts.digest}`)
    const mac = crypto.createHmac('sha256', secretKey).update(lines.join('\n'), 'utf8').digest('base64')
    return `HMACSHA256=${mac}`
}

function timestampNow(): string {
    return new Date().toISOString().slice(0, 19) + 'Z'
}

function signedHeaders(target: string, body?: string): Record<string, string> {
    const { clientId, secretKey } = config()
    const requestId = crypto.randomUUID()
    const timestamp = timestampNow()
    const digest = body !== undefined ? bodyDigest(body) : undefined
    return {
        'Client-Id': clientId,
        'Request-Id': requestId,
        'Request-Timestamp': timestamp,
        Signature: dokuSignature({ clientId, requestId, timestamp, target, digest }, secretKey),
    }
}

/** DOKU wants Indonesian mobile numbers as 628...; anything else is left out. */
function normalisePhone(phone: string | null | undefined): string | undefined {
    const digits = (phone || '').replace(/\D/g, '')
    if (digits.length < 9 || digits.length > 15) return undefined
    if (digits.startsWith('62')) return digits
    if (digits.startsWith('0')) return `62${digits.slice(1)}`
    if (digits.startsWith('8')) return `62${digits}`
    return undefined
}

/** expired_date comes as yyyyMMddHHmmss in Jakarta time (UTC+7). */
function parseDokuDate(value: unknown): Date | null {
    if (typeof value !== 'string' || !/^\d{14}$/.test(value)) return null
    const [y, mo, d, h, mi, s] = [value.slice(0, 4), value.slice(4, 6), value.slice(6, 8), value.slice(8, 10), value.slice(10, 12), value.slice(12, 14)]
    const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}+07:00`)
    return isNaN(date.getTime()) ? null : date
}

export interface CheckoutInput {
    /** Sent to DOKU as invoice_number; must be unique per checkout. */
    dokuInvoiceNumber: string
    amount: number
    customer: { name: string; email: string; phone?: string | null }
    /** Where DOKU sends the customer back after paying. */
    callbackUrl: string
    /** How long the payment page stays valid. */
    dueMinutes?: number
}

export async function createCheckout(input: CheckoutInput): Promise<{ url: string; expiresAt: Date }> {
    if (!isDokuConfigured()) throw new Error('DOKU is not configured')
    const { baseUrl } = config()
    const target = '/checkout/v1/payment'
    const phone = normalisePhone(input.customer.phone)
    const body = JSON.stringify({
        order: {
            amount: Math.round(input.amount),
            invoice_number: input.dokuInvoiceNumber,
            callback_url: input.callbackUrl,
            auto_redirect: true,
        },
        payment: { payment_due_date: input.dueMinutes ?? 60 * 24 },
        customer: {
            name: input.customer.name.slice(0, 50),
            email: input.customer.email,
            ...(phone ? { phone } : {}),
        },
    })

    const res = await fetch(`${baseUrl}${target}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...signedHeaders(target, body) },
        body,
        cache: 'no-store',
    })
    const data = (await res.json().catch(() => null)) as {
        response?: { payment?: { url?: string; expired_date?: string } }
        message?: string[] | string
        error?: { message?: string }
    } | null
    const url = data?.response?.payment?.url
    if (!res.ok || !url) {
        const message = data?.error?.message || (Array.isArray(data?.message) ? data?.message.join(', ') : data?.message) || `HTTP ${res.status}`
        throw new Error(`DOKU checkout failed: ${message}`)
    }
    const expiresAt = parseDokuDate(data?.response?.payment?.expired_date) ?? new Date(Date.now() + (input.dueMinutes ?? 60 * 24) * 60_000)
    return { url, expiresAt }
}

export type DokuStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'REFUNDED' | 'TIMEOUT' | 'REDIRECT' | 'UNKNOWN'

/** Asks DOKU directly; used when the customer returns and as a fallback to the notification. */
export async function checkStatus(dokuInvoiceNumber: string): Promise<{ status: DokuStatus; amount: number | null }> {
    if (!isDokuConfigured()) throw new Error('DOKU is not configured')
    const { baseUrl } = config()
    const target = `/orders/v1/status/${encodeURIComponent(dokuInvoiceNumber)}`
    const res = await fetch(`${baseUrl}${target}`, { headers: signedHeaders(target), cache: 'no-store' })
    const data = (await res.json().catch(() => null)) as {
        transaction?: { status?: string }
        order?: { amount?: number | string }
    } | null
    if (!res.ok || !data) return { status: 'UNKNOWN', amount: null }
    const status = (data.transaction?.status || 'UNKNOWN').toUpperCase() as DokuStatus
    const amount = data.order?.amount != null ? Number(data.order.amount) : null
    return { status, amount: Number.isFinite(amount) ? amount : null }
}

/**
 * Checks a notification DOKU sent to DOKU_NOTIFY_PATH. rawBody must be the
 * exact bytes received (the digest is over them), so read request.text().
 */
export function verifyNotification(headers: Headers, rawBody: string, target = DOKU_NOTIFY_PATH): boolean {
    const { clientId, secretKey } = config()
    if (!clientId || !secretKey) return false
    const headerClientId = headers.get('client-id') || ''
    const requestId = headers.get('request-id') || ''
    const timestamp = headers.get('request-timestamp') || ''
    const received = headers.get('signature') || ''
    if (headerClientId !== clientId || !requestId || !timestamp || !received) return false

    const expected = dokuSignature({ clientId, requestId, timestamp, target, digest: bodyDigest(rawBody) }, secretKey)
    const a = Buffer.from(expected)
    const b = Buffer.from(received)
    return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** Next DOKU invoice_number for an invoice: INV-..., then INV-...-2, -3 when a checkout expired. */
export function nextDokuInvoiceNumber(invoiceNumber: string, previous: string | null): string {
    if (!previous) return invoiceNumber
    const match = previous.match(/-(\d+)$/)
    const n = previous === invoiceNumber ? 1 : match ? Number(match[1]) : 1
    return `${invoiceNumber}-${n + 1}`
}
