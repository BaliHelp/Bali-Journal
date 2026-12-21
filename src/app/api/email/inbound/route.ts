import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { parseInboundEmail } from '@/lib/email/mailbox'

// Receives mail sent to info@/contact@ from the Cloudflare Email Worker
// (cloudflare/email-worker/worker.js) and stores it for the Admin Email panel.
// The Worker forwards every message to Gmail BEFORE calling this, so a
// failure here never loses mail - it only means it is missing from the panel.
//
// Auth: the shared secret in the x-inbound-secret header (INBOUND_EMAIL_SECRET).
// Body: the raw RFC 5322 message (only its headers when x-truncated is 1).

// Vercel caps a serverless request body at 4.5 MB; the Worker sends headers
// only for anything bigger, so this is a sanity bound, not the real limit.
const MAX_RAW_BYTES = 5 * 1024 * 1024

function secretMatches(given: string | null): boolean {
    const expected = process.env.INBOUND_EMAIL_SECRET
    if (!expected || !given) return false
    const a = Buffer.from(given)
    const b = Buffer.from(expected)
    return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(request: NextRequest) {
    if (!process.env.INBOUND_EMAIL_SECRET) {
        return NextResponse.json({ error: 'Inbound email is not configured' }, { status: 503 })
    }
    if (!secretMatches(request.headers.get('x-inbound-secret'))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const declared = Number(request.headers.get('content-length') || 0)
    if (declared > MAX_RAW_BYTES) {
        return NextResponse.json({ error: 'Message too large' }, { status: 413 })
    }

    try {
        const raw = await request.arrayBuffer()
        if (raw.byteLength === 0 || raw.byteLength > MAX_RAW_BYTES) {
            return NextResponse.json({ error: 'Empty or too large message' }, { status: 400 })
        }

        const parsed = await parseInboundEmail(raw, {
            from: request.headers.get('x-envelope-from'),
            to: request.headers.get('x-envelope-to'),
            truncated: request.headers.get('x-truncated') === '1',
        })

        const saved = await db.emailMessage.create({ data: { direction: 'INBOUND', ...parsed } })
        return NextResponse.json({ ok: true, id: saved.id })
    } catch (error) {
        // Same Message-ID already stored: the Worker retried. Not an error.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return NextResponse.json({ ok: true, duplicate: true })
        }
        console.error('Inbound email failed:', error)
        return NextResponse.json({ error: 'Failed to store message' }, { status: 500 })
    }
}
