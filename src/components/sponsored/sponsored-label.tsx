import { Megaphone, Info } from 'lucide-react'
import { LangText } from '@/components/i18n/lang-text'
import {
    SPONSORED_LABELS,
    SPONSORED_LABELS_ID,
    isSponsoredType,
    sponsoredDisclosure,
    sponsoredDisclosureId,
} from '@/lib/sponsored/content'
import { cn } from '@/lib/utils'

// Paid content must be recognisable at a glance (Dewan Pers, Pedoman
// Pemberitaan Media Siber). Same amber label everywhere it appears.

export function SponsoredBadge({ type, className }: { type: string | null | undefined; className?: string }) {
    if (!isSponsoredType(type)) return null
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-900',
                className,
            )}
        >
            <Megaphone className="h-3 w-3" aria-hidden="true" />
            <LangText en={SPONSORED_LABELS[type]} id={SPONSORED_LABELS_ID[type]} />
        </span>
    )
}

export function SponsoredDisclosure({ type, sponsorName }: { type: string; sponsorName?: string | null }) {
    return (
        <aside className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="note">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
                <LangText en={sponsoredDisclosure(type, sponsorName)} id={sponsoredDisclosureId(type, sponsorName)} />
            </p>
        </aside>
    )
}
