/**
 * Backfill featured images for PUBLISHED articles that ended up with none.
 *
 * Why (found 2026-12-21): checkImageSafety() only used gemini-3.6-flash,
 * which kept answering 503 while the funded Gemini keys were out of billing.
 * The gate fails closed, so every image candidate was thrown away and 88
 * published articles from Sep-Dec 2026 were saved with no photo
 * (imageSource = "Generation Failed"). The gate is fixed now; this repairs
 * the articles that already went out without a photo.
 *
 * Uses the AI-only strategy (Gemini -> Cloudflare FLUX -> Pollinations), with
 * NO random stock-photo fallback: a missing photo gets retried, not swapped
 * for an unrelated Picsum picture. Every image still goes through the NSFW
 * gate and the duplicate-hash guard inside generateAndStoreImage().
 *
 * Anonymous Pollinations allows 1 image per 45s per network, so with only
 * Pollinations working this runs at roughly 1 article a minute.
 *
 * Usage:
 *   npx tsx scripts/backfill-missing-images.ts                 # dry run: list only
 *   npx tsx scripts/backfill-missing-images.ts --apply         # generate + save
 *   npx tsx scripts/backfill-missing-images.ts --apply --limit 1
 *   npx tsx scripts/backfill-missing-images.ts --from 2026-10-01
 */
import 'dotenv/config'
import { db } from '@/lib/db'
import { generateAndStoreImage, IMAGE_STRATEGIES } from '@/lib/images/image-service'

const APPLY = process.argv.includes('--apply')
const argValue = (flag: string) => {
    const i = process.argv.indexOf(flag)
    return i >= 0 ? process.argv[i + 1] : undefined
}
const LIMIT = Number(argValue('--limit')) || Infinity
const FROM = new Date(`${argValue('--from') || '2026-09-01'}T00:00:00+08:00`)

const POLLINATIONS_GAP_MS = 47_000 // their anonymous limit is 45s; keep a margin
const MAX_ATTEMPTS = 3

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
    const articles = await db.article.findMany({
        where: {
            status: 'PUBLISHED',
            OR: [{ featuredImageUrl: null }, { featuredImageUrl: '' }],
            AND: [{ OR: [{ publishedAt: { gte: FROM } }, { createdAt: { gte: FROM } }] }],
        },
        select: { id: true, title: true, excerpt: true, content: true, category: true, featuredImageAlt: true, publishedAt: true },
        orderBy: { publishedAt: 'desc' }, // newest first: those are the most visible on the site
    })

    const queue = articles.slice(0, LIMIT)
    console.log(`${articles.length} published article(s) without a photo since ${FROM.toISOString().slice(0, 10)}; processing ${queue.length}. Mode: ${APPLY ? 'APPLY' : 'DRY RUN'}`)

    if (!APPLY) {
        for (const a of queue) console.log(`  ${a.publishedAt?.toISOString().slice(0, 10)} ${a.category.padEnd(10)} ${a.title}`)
        console.log('\nDry run only. Re-run with --apply to generate and save images.')
        return
    }

    let fixed = 0
    const failed: string[] = []
    let lastPollinationsAttempt = 0

    for (const [i, article] of queue.entries()) {
        let saved = false
        for (let attempt = 1; attempt <= MAX_ATTEMPTS && !saved; attempt++) {
            const wait = lastPollinationsAttempt + POLLINATIONS_GAP_MS - Date.now()
            if (wait > 0) await sleep(wait)

            const started = Date.now()
            const stored = await generateAndStoreImage(
                article.title,
                undefined,
                { category: article.category, excerpt: article.excerpt, content: article.content },
                [IMAGE_STRATEGIES.aiOnly]
            )
            // Unless Gemini or Cloudflare produced it, assume Pollinations was hit
            // and keep the next call 45s+ away from this one.
            if (!/Gemini|Cloudflare/.test(stored.source)) lastPollinationsAttempt = started

            if (!stored.localPath) {
                console.log(`[${i + 1}/${queue.length}] attempt ${attempt} failed: ${article.title.slice(0, 70)}`)
                continue
            }

            await db.article.update({
                where: { id: article.id },
                data: {
                    featuredImageUrl: stored.localPath,
                    featuredImageAlt: article.featuredImageAlt || article.title,
                    imageSource: stored.source,
                    imageHash: stored.hash,
                },
            })
            saved = true
            fixed++
            console.log(`[${i + 1}/${queue.length}] OK (${stored.source}): ${article.title.slice(0, 70)}`)
        }
        if (!saved) failed.push(`${article.id} | ${article.title}`)
    }

    console.log(`\nDone. Fixed ${fixed}/${queue.length}.`)
    if (failed.length) {
        console.log(`Still without a photo (${failed.length}) - safe to re-run the script later:`)
        for (const f of failed) console.log(`  ${f}`)
    }
}

main()
    .catch((error) => {
        console.error(error)
        process.exitCode = 1
    })
    .finally(() => db.$disconnect())
