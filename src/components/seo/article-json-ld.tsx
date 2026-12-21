import { SITE_NAME, SITE_ALTERNATE_NAMES, SITE_URL, SITE_DOMAIN } from '@/lib/site-config'
import {
  GROUP_ORGANIZATIONS,
  LEGAL_ENTITY,
  MEDIA_FORMER_NAME,
  MEDIA_FOUNDING_YEAR,
  MEDIA_ORIGINAL_BRAND,
  NEWSROOM_ADDRESS,
  NEWSROOM_GEO,
  type PostalAddressInfo,
} from '@/lib/company-info'

interface Article {
  id: string
  title: string
  slug: string
  excerpt: string
  content: string
  category: string
  featuredImageUrl: string | null
  featuredImageAlt: string | null
  publishedAt: Date | null
  updatedAt?: Date | null
  author?: { name: string | null } | null
}

interface ArticleJsonLdProps {
  article: Article
}

// Node ids for the organization graph that OrganizationJsonLd renders on
// every page (from the root layout). Other markup, such as an article's
// publisher, points at these ids instead of repeating the company details.
const ORGANIZATION_ID = `${SITE_URL}/#organization`
const LEGAL_ENTITY_ID = `${SITE_URL}/#legal-entity`
const OFFICE_ID = `${SITE_URL}/#office`
const INDONESIAN_VISAS_ID = `${GROUP_ORGANIZATIONS.indonesianVisas.url}/#organization`
const BALI_ENTERPRISES_ID = `${GROUP_ORGANIZATIONS.baliEnterprises.url}/#organization`

const LOGO = {
  '@type': 'ImageObject',
  url: `${SITE_URL}/icon-512.png`,
  width: 512,
  height: 512,
}

function postalAddress(address: PostalAddressInfo) {
  return { '@type': 'PostalAddress', ...address }
}

// Google's structured data spec requires `image` to be a fully-qualified
// absolute URL - featuredImageUrl is stored as a site-relative path
// (e.g. "/uploads/articles/foo.jpg"), which Next.js's own metadata API
// auto-resolves against metadataBase for og:image, but a hand-written
// JSON-LD <script> gets no such help and needs this done explicitly.
function toAbsoluteUrl(url: string): string {
  return url.startsWith('http') ? url : `${SITE_URL}${url}`
}

export function ArticleJsonLd({ article }: ArticleJsonLdProps) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.title,
    description: article.excerpt,
    // `image` is a REQUIRED field for Google News/Top Stories eligibility -
    // fall back to the site default OG image rather than an empty array so
    // an article with no featured image doesn't silently lose rich-result
    // eligibility entirely.
    image: [toAbsoluteUrl(article.featuredImageUrl || '/og-image.jpg')],
    datePublished: article.publishedAt?.toISOString(),
    dateModified: (article.updatedAt ?? article.publishedAt)?.toISOString(),
    author: {
      '@type': 'Person',
      name: article.author?.name || `Tim ${SITE_NAME}`,
    },
    // Same node as OrganizationJsonLd's NewsMediaOrganization (by @id),
    // which carries the address, parent organizations and legal entity.
    publisher: {
      '@type': 'NewsMediaOrganization',
      '@id': ORGANIZATION_ID,
      name: SITE_NAME,
      url: SITE_URL,
      logo: LOGO,
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/article/${article.slug}`,
    },
    articleSection: article.category,
    inLanguage: 'en',
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  )
}

export function WebsiteJsonLd() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    // Google's site-names guide: `url` is the canonical home page of the
    // domain, written with the trailing slash.
    url: `${SITE_URL}/`,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  )
}

export function BreadcrumbJsonLd({ items }: { items: { name: string; url: string }[] }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  )
}

// Bali Journal, the company that publishes it, and the group it belongs to,
// as one linked graph. Company details live here (and on the unlinked
// /legal-entity page) rather than on the visible pages, by the owners' choice.
export function OrganizationJsonLd() {
  const officeAddress = postalAddress(NEWSROOM_ADDRESS)
  const { advertisingActivity } = LEGAL_ENTITY

  const legalEntity = {
    '@type': 'Corporation',
    '@id': LEGAL_ENTITY_ID,
    name: LEGAL_ENTITY.name,
    legalName: LEGAL_ENTITY.name,
    alternateName: LEGAL_ENTITY.shortName,
    foundingDate: LEGAL_ENTITY.foundingDate,
    taxID: LEGAL_ENTITY.npwp.replace(/\s/g, ''),
    isicV4: advertisingActivity.isicV4,
    // `address` is the registered office on the NIB; `location` is where the
    // company actually works from.
    address: postalAddress(LEGAL_ENTITY.registeredOffice),
    location: { '@id': OFFICE_ID },
    identifier: LEGAL_ENTITY.registrations.map((registration) => ({
      '@type': 'PropertyValue',
      propertyID: registration.id,
      name: registration.label,
      value: registration.value,
      description: `Issued ${registration.issued}`,
    })),
  }

  const { indonesianVisas, baliEnterprises } = GROUP_ORGANIZATIONS

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NewsMediaOrganization',
        '@id': ORGANIZATION_ID,
        name: SITE_NAME,
        // Not "Bali Help": that name belongs to PT Indonesian Visas Agency,
        // whose own markup claims it. It stays in the description as history.
        alternateName: [...SITE_ALTERNATE_NAMES, MEDIA_FORMER_NAME],
        description: `News from Bali, Indonesia. Publishing since ${MEDIA_FOUNDING_YEAR}, first under the ${MEDIA_ORIGINAL_BRAND} brand and later as ${MEDIA_FORMER_NAME}.`,
        url: SITE_URL,
        logo: LOGO,
        foundingDate: MEDIA_FOUNDING_YEAR,
        address: officeAddress,
        location: {
          '@type': 'Place',
          '@id': OFFICE_ID,
          name: `${SITE_NAME} office`,
          address: officeAddress,
          geo: { '@type': 'GeoCoordinates', ...NEWSROOM_GEO },
        },
        parentOrganization: [{ '@id': LEGAL_ENTITY_ID }, { '@id': INDONESIAN_VISAS_ID }],
        areaServed: {
          '@type': 'AdministrativeArea',
          name: 'Bali',
        },
        sameAs: [
          'https://facebook.com/balijournal',
          'https://twitter.com/balijournal',
          'https://instagram.com/balijournal',
        ],
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          email: `info@${SITE_DOMAIN}`,
          areaServed: 'ID',
        },
      },
      legalEntity,
      {
        '@type': 'Corporation',
        '@id': INDONESIAN_VISAS_ID,
        name: indonesianVisas.name,
        legalName: indonesianVisas.legalName,
        taxID: indonesianVisas.taxID,
        url: indonesianVisas.url,
        parentOrganization: { '@id': BALI_ENTERPRISES_ID },
      },
      {
        '@type': 'Corporation',
        '@id': BALI_ENTERPRISES_ID,
        name: baliEnterprises.name,
        legalName: baliEnterprises.legalName,
        url: baliEnterprises.url,
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  )
}
