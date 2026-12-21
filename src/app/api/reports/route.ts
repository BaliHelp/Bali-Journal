import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { checkFormGuard } from '@/lib/auth/form-guard'
import { isGibberishSubmission } from '@/lib/email/spam'
import { notifyAdmin, notifyCustomer, siteLink, type DetailRow } from '@/lib/notify'

const CATEGORIES = ['TOURISM', 'INVESTMENT', 'INCIDENTS', 'LOCAL', 'JOBS', 'OPINION', 'GOVERNMENT'] as const
const SOURCE_TYPES = ['WITNESS', 'DOCUMENTS', 'INSIDER', 'HEARD', 'OTHER'] as const

const SOURCE_LABELS: Record<(typeof SOURCE_TYPES)[number], string> = {
  WITNESS: 'Saw it myself',
  DOCUMENTS: 'Has documents / photos',
  INSIDER: 'Works inside the organisation',
  HEARD: 'Heard it from others',
  OTHER: 'Other',
}

const reportSchema = z.object({
  title: z.string().trim().min(5, 'Title is too short').max(200),
  category: z.enum(CATEGORIES).default('LOCAL'),
  content: z.string().trim().min(20, 'Please describe what happened (at least 20 characters)').max(10000),
  explanation: z.string().trim().max(10000).optional().default(''),
  location: z.string().trim().max(200).optional().default(''),
  incidentDate: z.string().trim().max(100).optional().default(''),
  sourceType: z.enum(SOURCE_TYPES).optional(),
  wantsAnonymity: z.boolean().optional().default(false),
  sourceContact: z.string().trim().max(200).optional().default(''),
  evidenceLinks: z
    .array(z.string().trim().url().max(500).refine((u) => /^https?:\/\//i.test(u), 'Evidence links must start with http(s)://'))
    .max(20)
    .optional()
    .default([]),
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 })
    }

    const guard = checkFormGuard({
      request,
      form: 'report',
      honeypot: body.website,
      startedAt: body.startedAt,
      max: 5,
      windowMs: 60 * 60 * 1000,
    })
    if (!guard.ok) {
      // Bots that fill the hidden field get a normal reply and nothing is stored.
      if (guard.reason === 'honeypot') return NextResponse.json({ success: true })
      if (guard.reason === 'rate_limited') {
        return NextResponse.json({ success: false, error: 'Too many reports. Please try again later.' }, { status: 429 })
      }
      return NextResponse.json({ success: false, error: 'Please try again.' }, { status: 400 })
    }

    const parsed = reportSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })
    }
    const data = parsed.data
    const isSpam = isGibberishSubmission({ subject: data.title, message: data.content })

    const report = await db.report.create({
      data: {
        title: data.title,
        category: data.category,
        content: data.content,
        explanation: data.explanation || null,
        location: data.location || null,
        incidentDate: data.incidentDate || null,
        sourceType: data.sourceType || null,
        wantsAnonymity: data.wantsAnonymity,
        sourceContact: data.sourceContact || null,
        evidenceLinks: data.evidenceLinks.length ? JSON.stringify(data.evidenceLinks) : null,
        status: isSpam ? 'SPAM' : 'PENDING',
      },
    })

    // Spam is kept for review in Admin but does not send email.
    if (!isSpam) {
      const rows: DetailRow[] = [
        ['Title', data.title],
        ['Category', data.category],
        ['What happened', data.content],
        ['Explanation / context', data.explanation || '-'],
        ['Location', data.location || '-'],
        ['When', data.incidentDate || '-'],
        ['How the source knows', data.sourceType ? SOURCE_LABELS[data.sourceType] : '-'],
        ['Wants anonymity', data.wantsAnonymity ? 'YES - do not publish the source' : 'No'],
        ['Source contact', data.sourceContact || '-'],
        ['Evidence links', data.evidenceLinks.length ? data.evidenceLinks.join('\n') : '-'],
        ['Report ID', report.id],
      ]
      const contactIsEmail = z.string().email().safeParse(data.sourceContact).success

      await Promise.all([
        notifyAdmin({
          subject: `New report: ${data.title}`,
          intro: 'A reader submitted a news tip through Submit Report.',
          rows,
          link: { label: 'Open in Admin Dashboard', href: siteLink('/admin?tab=reports') },
          replyTo: contactIsEmail ? data.sourceContact : undefined,
        }),
        contactIsEmail
          ? // The address is unverified, so the receipt carries none of the
            // submitted text: it could be used to send someone else spam.
            notifyCustomer({
              to: data.sourceContact,
              subject: 'We received your report',
              paragraphs: [
                'Thank you for sending your report to Bali Journal.',
                'Our editors check every tip before anything is published. We may contact you at this address if we need more details.',
                data.wantsAnonymity
                  ? 'You asked to stay anonymous. We will not publish your name or contact details.'
                  : 'If you later want to stay anonymous, just reply to this email.',
              ],
              rows: [['Reference', report.id.slice(0, 8).toUpperCase()]],
            })
          : Promise.resolve(false),
      ])
    }

    return NextResponse.json({ success: true, reportId: report.id })
  } catch (error) {
    console.error('Report error:', error)
    return NextResponse.json({ success: false, error: 'Failed to submit the report' }, { status: 500 })
  }
}
