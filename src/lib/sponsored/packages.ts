import { db } from '@/lib/db'
import { SPONSORED_DESCRIPTIONS, SPONSORED_LABELS, SPONSORED_TYPES, type SponsoredTypeValue } from './content'

export interface SponsoredPackageView {
    type: SponsoredTypeValue
    label: string
    description: string
    /** null = not priced yet: the price is agreed with the final version. */
    price: number | null
}

/** The three products with prices set in Admin -> Sponsored -> Prices. */
export async function getSponsoredPackages(): Promise<SponsoredPackageView[]> {
    const rows = await db.sponsoredPackage.findMany()
    const byType = new Map(rows.map((r) => [r.type as string, r]))
    return SPONSORED_TYPES.map((type) => {
        const row = byType.get(type)
        return {
            type,
            label: SPONSORED_LABELS[type],
            description: row?.description?.trim() || SPONSORED_DESCRIPTIONS[type],
            price: row?.price ?? null,
        }
    })
}
