import { COMPANY_NAME, COMPANY_SHORT_NAME } from '@/lib/site-config'

// Company and office details used by the structured data (JSON-LD) and by
// the unlinked /legal-entity page. The owners chose not to show these on the
// regular pages: it is published for search engines, partners and regulators
// who look for it, not for readers.
//
// Company-level data only, taken from the founding documents (deed, SK AHU,
// TBNRI, NIB, Sertifikat Standar, NPWP card). Never add the directors',
// commissioners' or shareholders' personal data (NIK, birth dates, home
// addresses, shareholdings) here: everything in this file ends up public.

export interface PostalAddressInfo {
    streetAddress: string
    addressLocality: string
    addressRegion: string
    postalCode: string
    addressCountry: string
}

// The actual office - the "Bali Journal" place on Google Maps. It differs from
// the registered office below because the company rents and has moved since
// registering. Only the address and coordinates are published; the Maps link
// itself is deliberately not used anywhere on the site.
export const NEWSROOM_ADDRESS: PostalAddressInfo = {
    streetAddress: 'Jl. Diponegoro, Dauh Puri Klod, Kec. Denpasar Barat',
    addressLocality: 'Kota Denpasar',
    addressRegion: 'Bali',
    postalCode: '80113',
    addressCountry: 'ID',
}

export const NEWSROOM_GEO = { latitude: -8.6720394, longitude: 115.2154934 }

// Publishing since 2016 as Bali Help's media arm, then as NewsBali
// (newsbali.online) until the rebrand to Bali Journal in August 2026. The old
// domain shows a registrar parking page as of December 2026, so only the name
// is published, not the address.
export const MEDIA_FOUNDING_YEAR = '2016'
export const MEDIA_ORIGINAL_BRAND = 'Bali Help'
export const MEDIA_FORMER_NAME = 'NewsBali'

// The group Bali Journal belongs to: PT Bali Enterprises Group is the holding
// company of PT Indonesian Visas Agency. Names, NPWP and the "#organization"
// ids match what those two sites publish in their own JSON-LD.
export const GROUP_ORGANIZATIONS = {
    indonesianVisas: {
        name: 'Indonesian Visas',
        legalName: 'PT Indonesian Visas Agency',
        taxID: '0100000008117681',
        url: 'https://indonesianvisas.com',
    },
    baliEnterprises: {
        name: 'Bali Enterprises Group',
        legalName: 'PT Bali Enterprises Group',
        url: 'https://bali.enterprises',
    },
} as const

export interface CompanyRegistration {
    // Short machine-readable scheme name (schema.org PropertyValue.propertyID).
    id: string
    label: string
    value: string
    issued: string
}

export const LEGAL_ENTITY = {
    name: COMPANY_NAME,
    shortName: COMPANY_SHORT_NAME,
    legalForm: 'Perseroan Terbatas (PT), Swasta Nasional, PMDN',
    domicile: 'Kabupaten Badung, Bali',
    // Date of the deed of establishment (Akta Pendirian No. 53).
    foundingDate: '2026-09-07',
    // NPWP, as printed on the card; taxID uses the digits only.
    npwp: '1000 0000 1111 7505',
    taxOffice: 'KPP Pratama Badung Utara',
    registeredOffice: {
        streetAddress: 'Jl. Tibung Sari No.11 C, Br. Kwanjikel, Dalung, Kec. Kuta Utara',
        addressLocality: 'Kabupaten Badung',
        addressRegion: 'Bali',
        postalCode: '80361',
        addressCountry: 'ID',
    } satisfies PostalAddressInfo,
    // KBLI 73100 is the business line Bali Journal's advertising runs under.
    // The NIB lists it at the registered office.
    advertisingActivity: {
        kbli: '73100',
        isicV4: '7310',
        title: 'Aktivitas Periklanan (Advertising)',
        riskLevel: 'Rendah (low)',
    },
    registrations: [
        { id: 'AKTA', label: 'Deed of establishment (Akta Pendirian)', value: 'No. 53', issued: '7 September 2026' },
        {
            id: 'SK-AHU',
            label: 'Ministry of Law approval (SK Pengesahan Badan Hukum)',
            value: 'AHU-0073085.AH.01.01.TAHUN 2026',
            issued: '9 September 2026',
        },
        {
            id: 'DAFTAR-PERSEROAN',
            label: 'Company register (Daftar Perseroan)',
            value: 'AHU-0231375.AH.01.11.TAHUN 2026',
            issued: '9 September 2026',
        },
        {
            id: 'TBNRI',
            label: 'State Gazette supplement (Tambahan Berita Negara RI)',
            value: '17217/PT/2026',
            issued: '10 September 2026',
        },
        { id: 'NIB', label: 'Business ID (Nomor Induk Berusaha)', value: '1409260059827', issued: '14 September 2026' },
        {
            id: 'SERTIFIKAT-STANDAR',
            label: 'Sertifikat Standar, KBLI 82300 (Penyelenggaraan Konvensi dan Pameran Bisnis)',
            value: '14092600598270001',
            issued: '14 September 2026',
        },
    ] satisfies CompanyRegistration[],
}

export function formatAddress(address: PostalAddressInfo): string {
    return `${address.streetAddress}, ${address.addressLocality}, ${address.addressRegion} ${address.postalCode}, Indonesia`
}
