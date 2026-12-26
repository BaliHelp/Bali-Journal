import Image from '@/components/ui/safe-image'
import { SponsoredBadge, SponsoredDisclosure } from '@/components/sponsored/sponsored-label'
import { renderSponsoredContent } from '@/lib/sponsored/content'

// Body of a sponsored page (/partner/[slug]) and of the client's preview of
// the final version. The content is the editor's text, escaped and rendered
// by renderSponsoredContent(), so it is safe to inject.

export interface SponsoredViewData {
    type: string
    sponsorName: string
    title: string
    excerpt?: string | null
    content: string
    imageUrl?: string | null
}

export function SponsoredContentView({ data }: { data: SponsoredViewData }) {
    return (
        <div className="max-w-3xl mx-auto">
            <header className="mb-8">
                <div className="mb-4">
                    <SponsoredBadge type={data.type} />
                </div>
                <h1 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">{data.title}</h1>
                {data.excerpt && <p className="text-lg text-muted-foreground mb-6">{data.excerpt}</p>}
                <SponsoredDisclosure type={data.type} sponsorName={data.sponsorName} />
            </header>

            {data.imageUrl && (
                <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-lg bg-muted">
                    <Image src={data.imageUrl} alt={data.title} fill sizes="(min-width: 768px) 768px, 100vw" className="object-cover" priority />
                </div>
            )}

            <div
                className="prose prose-neutral dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{ __html: renderSponsoredContent(data.content) }}
            />
        </div>
    )
}
