import { db } from '@/lib/db'
import { notifyAdmin, notifyCustomer, siteLink } from '@/lib/notify'
import { SPONSORED_LABELS, plainExcerpt, renderSponsoredContent, slugify, type SponsoredTypeValue } from './content'

/** Public URL of a published sponsored order. */
export function sponsoredPublicPath(order: { type: string; finalSlug: string | null }): string | null {
    if (!order.finalSlug) return null
    return order.type === 'SPONSORED_PAGE' ? `/partner/${order.finalSlug}` : `/article/${order.finalSlug}`
}

/** A slug free in both sponsored_orders and articles (articles share /article/[slug]). */
export async function uniqueSponsoredSlug(base: string, excludeOrderId?: string): Promise<string> {
    const root = slugify(base) || 'partner'
    for (let i = 0; i < 50; i++) {
        const candidate = i === 0 ? root : `${root}-${i + 1}`
        const [order, article] = await Promise.all([
            db.sponsoredOrder.findFirst({ where: { finalSlug: candidate, ...(excludeOrderId ? { NOT: { id: excludeOrderId } } : {}) }, select: { id: true } }),
            db.article.findUnique({ where: { slug: candidate }, select: { id: true } }),
        ])
        if (!order && !article) return candidate
    }
    return `${root}-${Date.now().toString(36)}`
}

async function fallbackAuthorId(): Promise<string | null> {
    const admin = await db.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' }, select: { id: true } })
    return admin?.id ?? null
}

export type PublishResult =
    | { published: true; path: string }
    | { published: false; reason: 'not_found' | 'not_paid' | 'no_final_version' | 'scheduled' | 'already_published' | 'no_author' }

/**
 * Publishes a paid sponsored order. Advertorials and press releases become a
 * normal PUBLISHED article carrying sponsorType/sponsorName (so every page
 * that shows it can label it); a sponsored page is served at /partner/[slug].
 * Waits for desiredPublishDate when it is in the future (the schedule-check
 * cron publishes it then). Safe to call twice: only one call wins.
 */
export async function publishSponsoredOrder(orderId: string, options: { ignoreSchedule?: boolean } = {}): Promise<PublishResult> {
    const order = await db.sponsoredOrder.findUnique({
        where: { id: orderId },
        include: { advertiser: { include: { user: { select: { email: true, name: true } } } }, invoice: true },
    })
    if (!order) return { published: false, reason: 'not_found' }
    if (order.status === 'PUBLISHED') return { published: false, reason: 'already_published' }
    if (order.status !== 'PAID' || order.invoice?.status !== 'PAID') return { published: false, reason: 'not_paid' }
    if (!order.finalTitle || !order.finalContent || !order.finalSlug) return { published: false, reason: 'no_final_version' }
    if (!options.ignoreSchedule && order.desiredPublishDate && order.desiredPublishDate > new Date()) {
        return { published: false, reason: 'scheduled' }
    }

    const authorId = order.finalSentBy || (await fallbackAuthorId())
    if (!authorId) return { published: false, reason: 'no_author' }

    // An editorial article may have taken the slug since the final version was sent.
    const slug = order.type === 'SPONSORED_PAGE' ? order.finalSlug : await uniqueSponsoredSlug(order.finalSlug, order.id)
    const now = new Date()

    const won = await db.$transaction(async (tx) => {
        // Claim the order first so a concurrent call (webhook + admin click) cannot publish twice.
        const claimed = await tx.sponsoredOrder.updateMany({
            where: { id: order.id, status: 'PAID' },
            data: { status: 'PUBLISHED', publishedAt: now, finalSlug: slug },
        })
        if (claimed.count === 0) return false

        if (order.type !== 'SPONSORED_PAGE') {
            const article = await tx.article.create({
                data: {
                    title: order.finalTitle!,
                    slug,
                    excerpt: order.finalExcerpt?.trim() || plainExcerpt(order.finalContent!),
                    content: renderSponsoredContent(order.finalContent!),
                    category: order.category ?? 'LOCAL',
                    featuredImageUrl: order.finalImageUrl || null,
                    featuredImageAlt: order.finalImageUrl ? order.finalTitle : null,
                    imageSource: order.finalImageUrl ? 'client' : null,
                    status: 'PUBLISHED',
                    publishedAt: now,
                    authorId,
                    sponsorType: order.type,
                    sponsorName: order.advertiser.companyName,
                    // Paid content is not sent to newsletter subscribers.
                    newsletterSentAt: now,
                },
            })
            await tx.sponsoredOrder.update({ where: { id: order.id }, data: { articleId: article.id } })
        }
        return true
    })
    if (!won) return { published: false, reason: 'already_published' }

    const path = sponsoredPublicPath({ type: order.type, finalSlug: slug })!
    const label = SPONSORED_LABELS[order.type as SponsoredTypeValue]
    await Promise.all([
        notifyCustomer({
            to: order.advertiser.user.email,
            subject: `Your ${label.toLowerCase()} is live on Bali Journal`,
            paragraphs: [
                `Hi ${order.advertiser.user.name || order.advertiser.companyName},`,
                `Your ${label.toLowerCase()} "${order.finalTitle}" is now published. Thank you for working with Bali Journal.`,
            ],
            rows: [['Order', order.orderNumber], ['Published', now.toUTCString()]],
            link: { label: 'View it on Bali Journal', href: siteLink(path) },
        }),
        notifyAdmin({
            subject: `Published: ${label} ${order.orderNumber}`,
            intro: 'A paid sponsored order was published automatically.',
            rows: [['Client', order.advertiser.companyName], ['Title', order.finalTitle], ['Type', label]],
            link: { label: 'Open page', href: siteLink(path) },
        }),
    ])

    return { published: true, path }
}

/** Called by the schedule-check cron: publishes paid orders whose date has come. */
export async function publishDueSponsoredOrders(): Promise<{ published: number; checked: number }> {
    const due = await db.sponsoredOrder.findMany({
        where: {
            status: 'PAID',
            finalContent: { not: null },
            OR: [{ desiredPublishDate: null }, { desiredPublishDate: { lte: new Date() } }],
        },
        select: { id: true },
        take: 20,
    })
    let published = 0
    for (const { id } of due) {
        try {
            const result = await publishSponsoredOrder(id)
            if (result.published) published++
        } catch (error) {
            console.error('[sponsored] publish failed for', id, error)
        }
    }
    return { published, checked: due.length }
}
