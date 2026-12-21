import { NextRequest } from 'next/server'

// Cheap bot screen for public forms (contact, register) - no third-party
// service needed. Added 2026-12-21 after an audit found every one of the 95
// contact submissions since 2026-09-04 was bot spam: random-letter subject
// and message, sent 3 times within a minute, plus a fake account registered
// on /register with the same dotted Gmail address each time (30 accounts).
//
// Three checks, all invisible to a real visitor:
// 1. Honeypot: the pages render a hidden "website" field. People never see it,
//    form-filling bots fill every field.
// 2. Fill time: the pages send when the form was opened (startedAt). Under
//    MIN_FILL_MS, or missing (a bot posting straight to the API), is refused.
// 3. Per-IP rate limit, in memory - per server instance, so a soft cap only.
// A stronger option later is a CAPTCHA such as Cloudflare Turnstile.

const MIN_FILL_MS = 3_000
const MAX_FILL_MS = 24 * 60 * 60 * 1000

const hits = new Map<string, number[]>()

export function clientIp(request: NextRequest): string {
    return request.headers.get('x-forwarded-for')?.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown'
}

function overLimit(key: string, max: number, windowMs: number): boolean {
    const now = Date.now()
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs)
    recent.push(now)
    hits.set(key, recent)
    if (hits.size > 5_000) {
        for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k)
    }
    return recent.length > max
}

export interface FormGuardInput {
    request: NextRequest
    /** Rate-limit bucket, e.g. "contact" or "register". */
    form: string
    honeypot: unknown
    startedAt: unknown
    max: number
    windowMs: number
}

export type FormGuardResult = { ok: true } | { ok: false; reason: 'honeypot' | 'too_fast' | 'rate_limited' }

export function checkFormGuard({ request, form, honeypot, startedAt, max, windowMs }: FormGuardInput): FormGuardResult {
    if (typeof honeypot === 'string' && honeypot.trim() !== '') return { ok: false, reason: 'honeypot' }

    const opened = Number(startedAt)
    const elapsed = Date.now() - opened
    if (!Number.isFinite(opened) || elapsed < MIN_FILL_MS || elapsed > MAX_FILL_MS) return { ok: false, reason: 'too_fast' }

    if (overLimit(`${form}:${clientIp(request)}`, max, windowMs)) return { ok: false, reason: 'rate_limited' }
    return { ok: true }
}

/** Rate limit alone, for endpoints that are not forms (e.g. "start a payment"). */
export function isRateLimited(request: NextRequest, bucket: string, max: number, windowMs: number): boolean {
    return overLimit(`${bucket}:${clientIp(request)}`, max, windowMs)
}
