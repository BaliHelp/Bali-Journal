import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { checkFormGuard } from '@/lib/auth/form-guard'
import { isGibberishSubmission } from '@/lib/email/spam'

const contactSchema = z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(200),
    subject: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(5000),
})

export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => null)
        if (!body || typeof body !== 'object') {
            return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 })
        }

        const guard = checkFormGuard({
            request: req,
            form: 'contact',
            honeypot: body.website,
            startedAt: body.startedAt,
            max: 5,
            windowMs: 10 * 60 * 1000,
        })
        if (!guard.ok) {
            // A bot that filled the hidden field gets a normal-looking reply,
            // so it has no signal to adapt to. Nothing is stored.
            if (guard.reason === 'honeypot') return NextResponse.json({ success: true })
            if (guard.reason === 'rate_limited') {
                return NextResponse.json({ success: false, error: 'Too many messages. Please try again later.' }, { status: 429 })
            }
            return NextResponse.json({ success: false, error: 'Please try again.' }, { status: 400 })
        }

        const parsed = contactSchema.safeParse(body)
        if (!parsed.success) {
            return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })
        }
        const { name, email, subject, message } = parsed.data

        // Saved either way so nothing real is lost, but random-letter bot
        // messages go straight to the Spam folder of the Admin Email panel.
        const submission = await db.contactSubmission.create({
            data: {
                name,
                email,
                subject,
                message,
                status: isGibberishSubmission({ subject, message }) ? 'SPAM' : 'UNREAD',
            },
        })

        return NextResponse.json({ success: true, id: submission.id })
    } catch (error) {
        console.error('Contact Submission Error:', error)
        return NextResponse.json({ success: false, error: 'Failed to submit' }, { status: 500 })
    }
}
