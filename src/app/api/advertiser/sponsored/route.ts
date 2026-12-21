import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireAdvertiser } from '@/lib/ads/auth'
import { formatRupiah, notifyAdmin, notifyCustomer, siteLink } from '@/lib/notify'
import { SPONSORED_LABELS, SPONSORED_TYPES, generateOrderNumber } from '@/lib/sponsored/content'
import { getSponsoredPackages } from '@/lib/sponsored/packages'

const CATEGORIES = ['TOURISM', 'GOVERNMENT', 'INVESTMENT', 'INCIDENTS', 'LOCAL', 'JOBS', 'OPINION'] as const

const briefSchema = z.object({
    type: z.enum(SPONSORED_TYPES),
    title: z.string().trim().min(5, 'Title is too short').max(200),
    description: z.string().trim().min(30, 'Please describe what you want published (at least 30 characters)').max(20000),
    references: z
        .array(z.string().trim().url().max(1000).refine((u) => /^https?:\/\//i.test(u), 'Reference links must start with http(s)://'))
        .max(20)
        .optional()
        .default([]),
    category: z.enum(CATEGORIES).optional(),
    desiredPublishDate: z
        .string()
        .optional()
        .refine((v) => !v || !isNaN(new Date(v).getTime()), 'Invalid publish date'),
})

/** The signed-in advertiser's sponsored orders with their invoices. */
export async function GET() {
    const ctx = await requireAdvertiser()
    if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const orders = await db.sponsoredOrder.findMany({
        where: { advertiserId: ctx.advertiser.id },
        include: { invoice: true, article: { select: { slug: true } } },
        orderBy: { createdAt: 'desc' },
    })
    // Internal review notes stay internal.
    return NextResponse.json({
        orders: orders.map(({ reviewNotes: _notes, reviewedBy: _by, finalSentBy: _sentBy, ...order }) => order),
    })
}

/** A client sends a brief; nothing is invoiced until the editor sends the final version. */
export async function POST(req: NextRequest) {
    const ctx = await requireAdvertiser()
    if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (ctx.advertiser.status === 'REJECTED') {
        return NextResponse.json({ error: 'Your advertiser account was rejected. Please contact us.' }, { status: 403 })
    }

    const body = await req.json().catch(() => null)
    const parsed = briefSchema.safeParse(body)
    if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }
    const data = parsed.data
    const desiredPublishDate = data.desiredPublishDate ? new Date(data.desiredPublishDate) : null

    // Light cap against accidental double submits / abuse: 5 open briefs.
    const open = await db.sponsoredOrder.count({
        where: { advertiserId: ctx.advertiser.id, status: { in: ['SUBMITTED', 'IN_PRODUCTION'] } },
    })
    if (open >= 5) {
        return NextResponse.json({ error: 'You already have 5 briefs in review. Please wait for our team to process them.' }, { status: 429 })
    }

    try {
        const order = await db.sponsoredOrder.create({
            data: {
                orderNumber: generateOrderNumber(),
                type: data.type,
                advertiserId: ctx.advertiser.id,
                title: data.title,
                description: data.description,
                references: data.references.length ? JSON.stringify(data.references) : null,
                category: data.type === 'SPONSORED_PAGE' ? null : (data.category ?? 'LOCAL'),
                desiredPublishDate,
            },
        })

        const pkg = (await getSponsoredPackages()).find((p) => p.type === data.type)
        const label = SPONSORED_LABELS[data.type]
        const priceText = pkg?.price != null ? formatRupiah(pkg.price) : 'Confirmed with the final version'
        await Promise.all([
            notifyAdmin({
                subject: `New ${label} brief: ${ctx.advertiser.companyName}`,
                intro: `A client sent a ${label.toLowerCase()} brief. It needs internal verification before an editor writes the final version.`,
                rows: [
                    ['Order', order.orderNumber],
                    ['Type', label],
                    ['Client', ctx.advertiser.companyName],
                    ['Contact', `${ctx.user.name || '-'} / ${ctx.user.email} / ${ctx.advertiser.phone}`],
                    ['Title', data.title],
                    ['Brief', data.description],
                    ['References', data.references.length ? data.references.join('\n') : '-'],
                    ['Category', order.category || '-'],
                    ['Desired publish date', desiredPublishDate ? desiredPublishDate.toISOString().slice(0, 10) : 'As soon as possible'],
                    ['Package price', priceText],
                ],
                link: { label: 'Review in Admin Dashboard', href: siteLink('/admin?tab=sponsored') },
                replyTo: ctx.user.email,
            }),
            notifyCustomer({
                to: ctx.user.email,
                subject: `We received your ${label.toLowerCase()} brief (${order.orderNumber})`,
                paragraphs: [
                    `Hi ${ctx.user.name || ctx.advertiser.companyName},`,
                    'Thank you. Our team will verify your brief and references first. If it meets our editorial standards, an editor prepares the final version and sends it to you together with the invoice.',
                    'Nothing is published and nothing is charged until you have seen the final version and paid the invoice.',
                ],
                rows: [['Order', order.orderNumber], ['Type', label], ['Title', data.title], ['Price', priceText]],
                link: { label: 'Track your order', href: siteLink('/advertiser') },
            }),
        ])

        return NextResponse.json({ order })
    } catch (error) {
        console.error('Create sponsored order error:', error)
        return NextResponse.json({ error: 'Failed to submit the brief' }, { status: 500 })
    }
}
