import { cache } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { db } from '@/lib/db'
import { SITE_NAME, SITE_URL } from '@/lib/site-config'
import { plainExcerpt } from '@/lib/sponsored/content'
import { SponsoredContentView } from '@/components/sponsored/sponsored-content-view'

// Sponsored page: a paid standalone page for a client's brand or campaign.
// Not in the news feeds or the news sitemap; labelled as paid content.

export const revalidate = 300

const getPage = cache(async (slug: string) =>
    db.sponsoredOrder.findFirst({
        where: { finalSlug: slug, type: 'SPONSORED_PAGE', status: 'PUBLISHED' },
        include: { advertiser: { select: { companyName: true } } },
    }),
)

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params
    const page = await getPage(slug)
    if (!page || !page.finalTitle || !page.finalContent) return { title: 'Page not found' }
    const description = page.finalExcerpt || plainExcerpt(page.finalContent, 155)
    return {
        title: `${page.finalTitle} (Sponsored)`,
        description,
        alternates: { canonical: `/partner/${slug}` },
        openGraph: {
            title: page.finalTitle,
            description,
            url: `${SITE_URL}/partner/${slug}`,
            siteName: SITE_NAME,
            type: 'website',
            images: [page.finalImageUrl || `${SITE_URL}/og-image.jpg`],
        },
    }
}

export default async function PartnerPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const page = await getPage(slug)
    if (!page || !page.finalTitle || !page.finalContent) notFound()

    return (
        <div className="py-10">
            <div className="container mx-auto px-4">
                <SponsoredContentView
                    data={{
                        type: page.type,
                        sponsorName: page.advertiser.companyName,
                        title: page.finalTitle,
                        excerpt: page.finalExcerpt,
                        content: page.finalContent,
                        imageUrl: page.finalImageUrl,
                    }}
                />
            </div>
        </div>
    )
}
