import { Metadata } from 'next'
import { SITE_DOMAIN, SITE_NAME } from '@/lib/site-config'
import {
    GROUP_ORGANIZATIONS,
    LEGAL_ENTITY,
    MEDIA_FORMER_NAME,
    MEDIA_FOUNDING_YEAR,
    MEDIA_ORIGINAL_BRAND,
    NEWSROOM_ADDRESS,
    formatAddress,
} from '@/lib/company-info'

// Company details for partners, advertisers, payment providers and
// regulators who need to verify us. Deliberately unlisted: nothing on the
// site links here, it is not in the sitemap, and search engines are told
// not to index it. The same data is in the site-wide JSON-LD.
export const metadata: Metadata = {
    title: `Company Information - ${SITE_NAME}`,
    robots: {
        index: false,
        follow: false,
        googleBot: { index: false, follow: false },
    },
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="grid gap-1 border-b py-3 sm:grid-cols-[16rem_1fr] sm:gap-4">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-sm">{children}</dd>
        </div>
    )
}

export default function LegalEntityPage() {
    const { advertisingActivity, registrations } = LEGAL_ENTITY
    const { indonesianVisas, baliEnterprises } = GROUP_ORGANIZATIONS

    return (
        <div className="container mx-auto px-4 py-12 max-w-4xl">
            <h1 className="text-3xl font-bold mb-2">Company Information</h1>
            <p className="text-muted-foreground mb-10">
                Legal details of the company that publishes {SITE_NAME}. Questions:{' '}
                <a href={`mailto:info@${SITE_DOMAIN}`} className="text-primary hover:underline">
                    info@{SITE_DOMAIN}
                </a>
            </p>

            <section className="mb-10">
                <h2 className="text-xl font-semibold mb-2">Publisher</h2>
                <dl>
                    <Row label="Company name">{LEGAL_ENTITY.name}</Row>
                    <Row label="Legal form">{LEGAL_ENTITY.legalForm}</Row>
                    <Row label="Domicile">{LEGAL_ENTITY.domicile}</Row>
                    <Row label="Registered office">{formatAddress(LEGAL_ENTITY.registeredOffice)}</Row>
                    <Row label="Tax ID (NPWP)">
                        {LEGAL_ENTITY.npwp} ({LEGAL_ENTITY.taxOffice})
                    </Row>
                    {registrations.map((registration) => (
                        <Row key={registration.id} label={registration.label}>
                            {registration.value}, {registration.issued}
                        </Row>
                    ))}
                    <Row label={`Business line (KBLI ${advertisingActivity.kbli})`}>
                        {advertisingActivity.title}, risk level {advertisingActivity.riskLevel}, at the
                        registered office
                    </Row>
                </dl>
            </section>

            <section>
                <h2 className="text-xl font-semibold mb-2">{SITE_NAME}</h2>
                <dl>
                    <Row label="Publishing since">
                        {MEDIA_FOUNDING_YEAR}, first under the {MEDIA_ORIGINAL_BRAND} brand and later as{' '}
                        {MEDIA_FORMER_NAME}
                    </Row>
                    <Row label="Office">{formatAddress(NEWSROOM_ADDRESS)}</Row>
                    <Row label="Group">
                        {indonesianVisas.legalName}, part of {baliEnterprises.legalName}
                    </Row>
                </dl>
            </section>
        </div>
    )
}
