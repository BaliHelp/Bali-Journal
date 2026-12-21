// Shared pieces for paid content: labels, disclosure text and a small, safe
// text-to-HTML converter for the editor's final version.
//
// Dewan Pers, Pedoman Pemberitaan Media Siber: paid content must be clearly
// marked so readers can tell it apart from journalism. Every place that shows
// a sponsored article or page uses the labels below.

export const SPONSORED_TYPES = ['ADVERTORIAL', 'PRESS_RELEASE', 'SPONSORED_PAGE'] as const
export type SponsoredTypeValue = (typeof SPONSORED_TYPES)[number]

export const SPONSORED_LABELS: Record<SponsoredTypeValue, string> = {
    ADVERTORIAL: 'Advertorial',
    PRESS_RELEASE: 'Press Release',
    SPONSORED_PAGE: 'Sponsored Page',
}

export const SPONSORED_LABELS_ID: Record<SponsoredTypeValue, string> = {
    ADVERTORIAL: 'Advertorial',
    PRESS_RELEASE: 'Rilis Pers',
    SPONSORED_PAGE: 'Halaman Sponsor',
}

/** Shown to clients when they choose a product. */
export const SPONSORED_DESCRIPTIONS: Record<SponsoredTypeValue, string> = {
    ADVERTORIAL:
        'A story about your business, written and edited by our team from your brief. Published in the news feed with an "Advertorial" label.',
    PRESS_RELEASE:
        'Your official announcement, checked and formatted by our editors. Published in the news feed with a "Press Release" label.',
    SPONSORED_PAGE:
        'A standalone page for your brand or campaign at balijournal.com/partner/your-name. Not shown in the news feed.',
}

/** Disclosure box under the headline. */
export function sponsoredDisclosure(type: SponsoredTypeValue | string, sponsorName?: string | null): string {
    const who = sponsorName?.trim() || 'a partner'
    switch (type) {
        case 'PRESS_RELEASE':
            return `This is a press release from ${who}. It was checked and formatted by Bali Journal editors but was not written by our journalists. The content is the responsibility of the issuer.`
        case 'SPONSORED_PAGE':
            return `This page is paid content from ${who}. It is not part of Bali Journal's independent reporting.`
        default:
            return `This is an advertorial: paid content produced for ${who}. It is not part of Bali Journal's independent reporting.`
    }
}

/** Indonesian version of sponsoredDisclosure(). */
export function sponsoredDisclosureId(type: SponsoredTypeValue | string, sponsorName?: string | null): string {
    const who = sponsorName?.trim() || 'mitra'
    switch (type) {
        case 'PRESS_RELEASE':
            return `Ini adalah rilis pers dari ${who}. Telah diperiksa dan disunting redaksi Bali Journal, tetapi tidak ditulis oleh jurnalis kami. Isi menjadi tanggung jawab penerbit rilis.`
        case 'SPONSORED_PAGE':
            return `Halaman ini adalah konten berbayar dari ${who} dan bukan bagian dari liputan independen Bali Journal.`
        default:
            return `Ini adalah advertorial: konten berbayar yang dibuat untuk ${who} dan bukan bagian dari liputan independen Bali Journal.`
    }
}

export function isSponsoredType(value: unknown): value is SponsoredTypeValue {
    return typeof value === 'string' && (SPONSORED_TYPES as readonly string[]).includes(value)
}

export function slugify(text: string): string {
    return text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/g, '')
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

/** Only http(s) links survive; everything else is shown as text. */
function safeHref(url: string): string | null {
    try {
        const parsed = new URL(url)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null
    } catch {
        return null
    }
}

/** **bold**, *italic* and [text](https://...) on an already-escaped line. */
function inline(escaped: string): string {
    return escaped
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label: string, url: string) => {
            // url was escaped with the rest of the line; undo &amp; for parsing only
            const href = safeHref(url.replace(/&amp;/g, '&'))
            return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="sponsored noopener">${label}</a>` : match
        })
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
}

/**
 * The editor writes the final version as plain text with a few marks:
 *   blank line   new paragraph
 *   ## Heading   subheading (### for a smaller one)
 *   - item       bullet list
 *   > quote      quotation
 *   **bold**, *italic*, [link text](https://...)
 * Everything is HTML-escaped first, so the client's references can never
 * inject markup or scripts into the page. Links get rel="sponsored".
 */
export function renderSponsoredContent(source: string): string {
    const blocks = source.replace(/\r\n?/g, '\n').split(/\n{2,}/)
    const html: string[] = []
    for (const raw of blocks) {
        const block = raw.trim()
        if (!block) continue
        const lines = block.split('\n').map((l) => l.trim())
        if (/^#{2,3}\s/.test(lines[0]) && lines.length === 1) {
            const level = lines[0].startsWith('###') ? 'h3' : 'h2'
            html.push(`<${level}>${inline(escapeHtml(lines[0].replace(/^#{2,3}\s+/, '')))}</${level}>`)
        } else if (lines.every((l) => /^[-*]\s+/.test(l))) {
            html.push(`<ul>${lines.map((l) => `<li>${inline(escapeHtml(l.replace(/^[-*]\s+/, '')))}</li>`).join('')}</ul>`)
        } else if (lines.every((l) => l.startsWith('>'))) {
            html.push(`<blockquote><p>${lines.map((l) => inline(escapeHtml(l.replace(/^>\s?/, '')))).join('<br />')}</p></blockquote>`)
        } else {
            html.push(`<p>${lines.map((l) => inline(escapeHtml(l))).join('<br />')}</p>`)
        }
    }
    return html.join('\n')
}

/** First ~160 characters of the content as plain text, for excerpts/meta. */
export function plainExcerpt(source: string, max = 160): string {
    const text = source
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/^\s*(#{1,3}|[-*]|>)\s+/gm, '')
        .replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1')
        .replace(/\s+/g, ' ')
        .trim()
    return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

export function generateOrderNumber(): string {
    const date = new Date()
    const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase()
    return `SP-${stamp}-${suffix}`
}

/** Parses the stored JSON array of reference URLs; tolerates bad data. */
export function parseReferences(value: string | null | undefined): string[] {
    if (!value) return []
    try {
        const parsed = JSON.parse(value)
        return Array.isArray(parsed) ? parsed.filter((u): u is string => typeof u === 'string' && safeHref(u) !== null) : []
    } catch {
        return []
    }
}

// Hosts next/image accepts (images.remotePatterns in next.config.ts). The
// final image of an advertorial becomes an article's featured image, which
// next/image renders on cards and the article page: a URL from any other host
// would break those pages, so the editor uploads the client's image instead.
const IMAGE_HOSTS = [
    'images.unsplash.com',
    '*.cloudinary.com',
    '*.googleusercontent.com',
    'i.ibb.co',
    'upmuvcahgmzuztdhdzap.supabase.co',
    '*.public.blob.vercel-storage.com',
]

export function isAllowedImageUrl(value: string): boolean {
    try {
        const url = new URL(value)
        if (url.protocol !== 'https:') return false
        return IMAGE_HOSTS.some((host) =>
            host.startsWith('*.') ? url.hostname.endsWith(host.slice(1)) : url.hostname === host,
        )
    } catch {
        return false
    }
}
