import { db } from '@/lib/db'
import { AdsOrderFlow } from '@/components/ads/ads-order-flow'
import { SponsoredOrderFlow } from '@/components/ads/sponsored-order-flow'
import { getSponsoredPackages } from '@/lib/sponsored/packages'

export const metadata = {
  title: 'Advertise on Bali Journal - Banner Ads & Sponsored Content',
  description:
    'Banner ad slots with prices, plus advertorials, press releases and sponsored pages written to our editorial standards. Order directly online.',
  alternates: {
    canonical: '/ads',
  },
}

export const revalidate = 60

async function getPricedSlots() {
  return db.adSlot.findMany({
    where: { pricePerDay: { not: null } },
    orderBy: { pricePerDay: 'asc' },
  })
}

export default async function AdsPage() {
  const [slots, packages] = await Promise.all([getPricedSlots(), getSponsoredPackages()])

  return (
    <div className="container mx-auto max-w-5xl px-4 py-10">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Place Ads</h1>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Banner ads go live as soon as the invoice is paid. Sponsored content is written with our editors and published after
          verification and payment.
        </p>
        <nav className="mt-4 flex justify-center gap-4 text-sm">
          <a href="#banner-ads" className="text-primary underline-offset-4 hover:underline">Banner Ads</a>
          <a href="#sponsored-content" className="text-primary underline-offset-4 hover:underline">Sponsored Content</a>
        </nav>
      </div>

      <section id="banner-ads" className="mb-14 scroll-mt-24">
        <h2 className="mb-2 text-2xl font-bold">Banner Ads</h2>
        <p className="mb-5 text-muted-foreground">
          Check available slot sizes and prices, pick your dates, and place your order directly - no separate account needed.
        </p>
        <AdsOrderFlow slots={slots} />
      </section>

      <section id="sponsored-content" className="scroll-mt-24">
        <h2 className="mb-2 text-2xl font-bold">Sponsored Content</h2>
        <p className="mb-5 text-muted-foreground">
          Advertorials, press releases and sponsored pages. Every piece is verified by the Bali Journal team, edited to our
          standards and clearly labelled for readers.
        </p>
        <SponsoredOrderFlow packages={packages} />
      </section>
    </div>
  )
}
