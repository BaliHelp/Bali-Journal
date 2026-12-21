export const SITE_NAME = 'Bali Journal'
// Backup site names for Google Search, in order of preference. Google shows
// the bare domain ("balijournal.com") when it isn't confident in SITE_NAME -
// e.g. because "Bali Journal" reads as generic next to the many academic
// "Bali ... Journal" sites - and its site-names guide says it "strongly
// considers" alternateName in that case.
export const SITE_ALTERNATE_NAMES = ['Bali Journal News', 'BaliJournal']
export const SITE_URL = 'https://www.balijournal.com'
export const SITE_DOMAIN = 'balijournal.com'
/** Sender of every automatic email (codes, receipts, invoices, notifications, newsletter). Cloudflare Email Routing delivers replies. */
export const OFFICE_EMAIL = `office@${SITE_DOMAIN}`
export const COMPANY_NAME = 'PT Indonesia Oncharge Advertising'
export const COMPANY_SHORT_NAME = 'PT Oncharge'
// Shared "Last Updated" date for legal/editorial policy pages - a fixed
// string, not new Date(), so it actually reflects the revision date
// instead of always showing today whenever the page happens to be loaded.
// Bump this string when one of those pages is next substantively revised.
export const LEGAL_PAGES_LAST_UPDATED = 'September 1, 2026'
// The privacy policy was rewritten on its own (Google sign-in disclosure
// for Google's OAuth brand verification), so it carries its own date.
export const PRIVACY_POLICY_LAST_UPDATED = 'December 21, 2026'
