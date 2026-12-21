'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CheckCircle2, FileText, Loader2, Megaphone, Newspaper, PanelsTopLeft } from 'lucide-react'
import { HoneypotField } from '@/components/auth/bot-guard'
import { useLang } from '@/lib/use-lang'

// Sponsored content ordering on /ads: the client sends a brief and references;
// the Bali Journal team verifies it, an editor writes the final version and
// sends it with the invoice; it is published once the invoice is paid.

export interface SponsoredPackageRow {
    type: 'ADVERTORIAL' | 'PRESS_RELEASE' | 'SPONSORED_PAGE'
    label: string
    description: string
    price: number | null
}

type AuthState = 'loading' | 'anon' | 'user' | 'advertiser'

const ICONS = { ADVERTORIAL: Newspaper, PRESS_RELEASE: FileText, SPONSORED_PAGE: PanelsTopLeft }

const CATEGORIES = [
    { value: 'LOCAL', en: 'Local', id: 'Lokal' },
    { value: 'TOURISM', en: 'Tourism', id: 'Pariwisata' },
    { value: 'INVESTMENT', en: 'Investment', id: 'Investasi' },
    { value: 'JOBS', en: 'Jobs', id: 'Lowongan' },
    { value: 'GOVERNMENT', en: 'Government', id: 'Pemerintahan' },
    { value: 'OPINION', en: 'Opinion', id: 'Opini' },
]

const translations = {
    en: {
        heading: 'Sponsored Content',
        intro: 'Publish a story, announcement or page for your business, written to our editorial standards and clearly labelled for readers.',
        steps: ['Send your brief', 'Our team verifies it', 'Editor sends the final version + invoice', 'You pay', 'Published'],
        priceOnRequest: 'Price confirmed with the final version',
        from: 'Price',
        typeNames: { ADVERTORIAL: 'Advertorial', PRESS_RELEASE: 'Press Release', SPONSORED_PAGE: 'Sponsored Page' },
        order: 'Send a brief',
        dialogTitle: (label: string) => `Order: ${label}`,
        dialogDesc: 'Tell us what you want published. You pay only after you have seen and approved the final version.',
        typeLabel: 'Ordering as',
        typeCompany: 'Company',
        typeIndividual: 'Individual',
        nameLabel: 'Company / Brand Name',
        nameLabelIndividual: 'Full Name',
        phoneLabel: 'Phone / WhatsApp',
        contactNameLabel: 'Contact Person Name',
        emailLabel: 'Email',
        passwordLabel: 'Password',
        confirmPasswordLabel: 'Confirm Password',
        orderingAs: (name: string) => `Ordering as ${name}`,
        titleLabel: 'Working title',
        titlePlaceholder: 'e.g. New beach club opens in Canggu with local hiring program',
        descLabel: 'Brief / Description',
        descPlaceholder: 'What should the story or page say? Key facts, messages, quotes, contact details, what makes it newsworthy...',
        refsLabel: 'References (optional)',
        refsPlaceholder: 'Links to your press kit, photos, website, documents (one per line)',
        refsHint: 'Our team checks every reference during verification.',
        categoryLabel: 'Category',
        dateLabel: 'Preferred publish date (optional)',
        agree: (label: string) =>
            `I understand the content will be edited by Bali Journal, labelled as "${label}", and published only after verification and payment.`,
        agreeFirst: 'Please confirm the statement above.',
        submit: 'Send brief',
        successTitle: 'Brief sent',
        successBody: (n: string) => `Your order number is ${n}. We emailed you a confirmation and will contact you after verification.`,
        toDashboard: 'Go to my dashboard',
        close: 'Close',
        passwordMismatch: 'Passwords do not match',
        passwordTooShort: 'Password must be at least 6 characters',
        badLink: (l: string) => `This reference does not look like a web address: ${l}`,
        genericError: 'Something went wrong',
    },
    id: {
        heading: 'Konten Bersponsor',
        intro: 'Terbitkan berita, pengumuman, atau halaman untuk bisnis Anda, ditulis sesuai standar redaksi kami dan diberi label jelas untuk pembaca.',
        steps: ['Kirim brief', 'Tim kami memverifikasi', 'Editor mengirim versi final + invoice', 'Anda membayar', 'Terbit'],
        priceOnRequest: 'Harga dikonfirmasi bersama versi final',
        from: 'Harga',
        typeNames: { ADVERTORIAL: 'Advertorial', PRESS_RELEASE: 'Rilis Pers', SPONSORED_PAGE: 'Halaman Sponsor' },
        order: 'Kirim brief',
        dialogTitle: (label: string) => `Pesan: ${label}`,
        dialogDesc: 'Ceritakan apa yang ingin diterbitkan. Anda baru membayar setelah melihat dan menyetujui versi final.',
        typeLabel: 'Memesan sebagai',
        typeCompany: 'Perusahaan',
        typeIndividual: 'Perorangan',
        nameLabel: 'Nama Perusahaan / Brand',
        nameLabelIndividual: 'Nama Lengkap',
        phoneLabel: 'Nomor Telepon / WhatsApp',
        contactNameLabel: 'Nama Penanggung Jawab',
        emailLabel: 'Email',
        passwordLabel: 'Password',
        confirmPasswordLabel: 'Konfirmasi Password',
        orderingAs: (name: string) => `Memesan sebagai ${name}`,
        titleLabel: 'Judul sementara',
        titlePlaceholder: 'mis. Beach club baru di Canggu buka dengan program rekrutmen warga lokal',
        descLabel: 'Brief / Deskripsi',
        descPlaceholder: 'Apa yang ingin disampaikan? Fakta utama, pesan, kutipan, kontak, apa yang membuatnya layak diberitakan...',
        refsLabel: 'Referensi (opsional)',
        refsPlaceholder: 'Link press kit, foto, website, dokumen (satu per baris)',
        refsHint: 'Tim kami memeriksa setiap referensi saat verifikasi.',
        categoryLabel: 'Kategori',
        dateLabel: 'Tanggal terbit yang diinginkan (opsional)',
        agree: (label: string) =>
            `Saya memahami konten akan disunting oleh Bali Journal, diberi label "${label}", dan baru terbit setelah verifikasi dan pembayaran.`,
        agreeFirst: 'Mohon centang pernyataan di atas.',
        submit: 'Kirim brief',
        successTitle: 'Brief terkirim',
        successBody: (n: string) => `Nomor order Anda ${n}. Konfirmasi sudah dikirim ke email Anda dan kami akan menghubungi Anda setelah verifikasi.`,
        toDashboard: 'Buka dashboard saya',
        close: 'Tutup',
        passwordMismatch: 'Konfirmasi password tidak cocok',
        passwordTooShort: 'Password minimal 6 karakter',
        badLink: (l: string) => `Referensi ini bukan alamat web yang valid: ${l}`,
        genericError: 'Terjadi kesalahan',
    },
}

function formatRupiah(amount: number) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

function parseLinks(raw: string): { links: string[]; invalid: string | null } {
    const links: string[] = []
    for (const line of raw.split('\n').map((l) => l.trim()).filter(Boolean)) {
        const candidate = /^https?:\/\//i.test(line) ? line : `https://${line}`
        try {
            const url = new URL(candidate)
            if (!url.hostname.includes('.')) return { links, invalid: line }
            links.push(url.toString())
        } catch {
            return { links, invalid: line }
        }
    }
    return { links, invalid: null }
}

export function SponsoredOrderFlow({ packages }: { packages: SponsoredPackageRow[] }) {
    const lang = useLang()
    const t = translations[lang]

    const [authState, setAuthState] = useState<AuthState>('loading')
    const [existingName, setExistingName] = useState<string | null>(null)

    const [selected, setSelected] = useState<SponsoredPackageRow | null>(null)
    const [advertiserType, setAdvertiserType] = useState<'COMPANY' | 'INDIVIDUAL'>('COMPANY')
    const [displayName, setDisplayName] = useState('')
    const [phone, setPhone] = useState('')
    const [contactName, setContactName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const [references, setReferences] = useState('')
    const [category, setCategory] = useState('LOCAL')
    const [desiredDate, setDesiredDate] = useState('')
    const [agreed, setAgreed] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [doneOrder, setDoneOrder] = useState<string | null>(null)
    const openedAt = useRef(0)
    const honeypotRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        async function checkAuth() {
            const advertiserRes = await fetch('/api/advertiser/profile')
            if (advertiserRes.ok) {
                const data = await advertiserRes.json()
                setAuthState('advertiser')
                setExistingName(data.advertiser?.companyName ?? null)
                return
            }
            const sessionRes = await fetch('/api/auth/session')
            if (sessionRes.ok) {
                const data = await sessionRes.json()
                if (data.user) {
                    setAuthState('user')
                    setContactName(data.user.name || '')
                    setEmail(data.user.email || '')
                    return
                }
            }
            setAuthState('anon')
        }
        checkAuth().catch(() => setAuthState('anon'))
    }, [])

    function open(pkg: SponsoredPackageRow) {
        setSelected(pkg)
        setError(null)
        setDoneOrder(null)
        setAgreed(false)
        openedAt.current = Date.now()
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (!selected) return
        setError(null)

        if (authState === 'anon') {
            if (password !== confirmPassword) return setError(t.passwordMismatch)
            if (password.length < 6) return setError(t.passwordTooShort)
        }
        const { links, invalid } = parseLinks(references)
        if (invalid) return setError(t.badLink(invalid))
        if (!agreed) return setError(t.agreeFirst)

        setSubmitting(true)
        try {
            if (authState !== 'advertiser') {
                const identityBody =
                    authState === 'anon'
                        ? {
                              email, password, name: contactName, advertiserType, companyName: displayName, phone,
                              website: honeypotRef.current?.value || '', startedAt: openedAt.current,
                          }
                        : { advertiserType, companyName: displayName, phone }
                const identityRes = await fetch('/api/advertiser/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(identityBody),
                })
                const identityData = await identityRes.json().catch(() => ({}))
                if (!identityRes.ok) throw new Error(identityData.error || t.genericError)
                setAuthState('advertiser')
                setExistingName(identityData.advertiser?.companyName ?? displayName)
            }

            const res = await fetch('/api/advertiser/sponsored', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: selected.type,
                    title,
                    description,
                    references: links,
                    category: selected.type === 'SPONSORED_PAGE' ? undefined : category,
                    desiredPublishDate: desiredDate || undefined,
                }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || t.genericError)
            setDoneOrder(data.order.orderNumber)
            setTitle('')
            setDescription('')
            setReferences('')
            setDesiredDate('')
        } catch (err) {
            setError(err instanceof Error ? err.message : t.genericError)
        } finally {
            setSubmitting(false)
        }
    }

    const label = selected ? t.typeNames[selected.type] : ''
    const today = new Date().toISOString().slice(0, 10)

    return (
        <>
            <ol className="mb-6 grid gap-2 text-sm sm:grid-cols-5">
                {t.steps.map((step, i) => (
                    <li key={step} className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                            {i + 1}
                        </span>
                        <span className="leading-tight">{step}</span>
                    </li>
                ))}
            </ol>

            <div className="grid gap-4 md:grid-cols-3">
                {packages.map((pkg) => {
                    const Icon = ICONS[pkg.type]
                    return (
                        <div key={pkg.type} className="flex flex-col rounded-xl border bg-card p-5">
                            <div className="mb-3 flex items-center gap-2">
                                <Icon className="h-5 w-5 text-primary" />
                                <h3 className="font-semibold">{t.typeNames[pkg.type]}</h3>
                            </div>
                            <p className="mb-4 flex-1 text-sm text-muted-foreground">{pkg.description}</p>
                            <p className="mb-4 text-sm">
                                {pkg.price != null ? (
                                    <>
                                        <span className="text-muted-foreground">{t.from}: </span>
                                        <span className="text-lg font-bold">{formatRupiah(pkg.price)}</span>
                                    </>
                                ) : (
                                    <span className="text-muted-foreground">{t.priceOnRequest}</span>
                                )}
                            </p>
                            <Button onClick={() => open(pkg)}>
                                <Megaphone className="mr-2 h-4 w-4" />
                                {t.order}
                            </Button>
                        </div>
                    )
                })}
            </div>

            <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
                <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
                    {selected && doneOrder ? (
                        <div className="py-6 text-center">
                            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-green-600" />
                            <DialogTitle className="mb-2">{t.successTitle}</DialogTitle>
                            <DialogDescription className="mb-6">{t.successBody(doneOrder)}</DialogDescription>
                            <div className="flex justify-center gap-2">
                                <Button asChild>
                                    <Link href="/advertiser">{t.toDashboard}</Link>
                                </Button>
                                <Button variant="outline" onClick={() => setSelected(null)}>
                                    {t.close}
                                </Button>
                            </div>
                        </div>
                    ) : selected ? (
                        <>
                            <DialogHeader>
                                <DialogTitle>{t.dialogTitle(label)}</DialogTitle>
                                <DialogDescription>{t.dialogDesc}</DialogDescription>
                            </DialogHeader>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <HoneypotField ref={honeypotRef} />
                                {error && (
                                    <Alert variant="destructive">
                                        <AlertDescription>{error}</AlertDescription>
                                    </Alert>
                                )}

                                {authState === 'advertiser' ? (
                                    <p className="text-sm text-muted-foreground">{t.orderingAs(existingName || '')}</p>
                                ) : (
                                    <>
                                        <div className="space-y-2">
                                            <Label>{t.typeLabel}</Label>
                                            <RadioGroup
                                                value={advertiserType}
                                                onValueChange={(v) => setAdvertiserType(v as 'COMPANY' | 'INDIVIDUAL')}
                                                className="flex gap-4"
                                            >
                                                <label className="flex items-center gap-2 text-sm">
                                                    <RadioGroupItem value="COMPANY" /> {t.typeCompany}
                                                </label>
                                                <label className="flex items-center gap-2 text-sm">
                                                    <RadioGroupItem value="INDIVIDUAL" /> {t.typeIndividual}
                                                </label>
                                            </RadioGroup>
                                        </div>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <div className="space-y-2">
                                                <Label htmlFor="sp-name">{advertiserType === 'COMPANY' ? t.nameLabel : t.nameLabelIndividual}</Label>
                                                <Input id="sp-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="sp-phone">{t.phoneLabel}</Label>
                                                <Input id="sp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                                            </div>
                                        </div>
                                        {authState === 'anon' && (
                                            <>
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    <div className="space-y-2">
                                                        <Label htmlFor="sp-contact">{t.contactNameLabel}</Label>
                                                        <Input id="sp-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} required />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="sp-email">{t.emailLabel}</Label>
                                                        <Input id="sp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div className="space-y-2">
                                                        <Label htmlFor="sp-pass">{t.passwordLabel}</Label>
                                                        <Input id="sp-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="sp-pass2">{t.confirmPasswordLabel}</Label>
                                                        <Input id="sp-pass2" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </>
                                )}

                                <div className="space-y-2">
                                    <Label htmlFor="sp-title">{t.titleLabel}</Label>
                                    <Input
                                        id="sp-title"
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder={t.titlePlaceholder}
                                        required
                                        minLength={5}
                                        maxLength={200}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="sp-desc">{t.descLabel}</Label>
                                    <Textarea
                                        id="sp-desc"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder={t.descPlaceholder}
                                        rows={7}
                                        required
                                        minLength={30}
                                        maxLength={20000}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="sp-refs">{t.refsLabel}</Label>
                                    <Textarea
                                        id="sp-refs"
                                        value={references}
                                        onChange={(e) => setReferences(e.target.value)}
                                        placeholder={t.refsPlaceholder}
                                        rows={3}
                                    />
                                    <p className="text-xs text-muted-foreground">{t.refsHint}</p>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {selected.type !== 'SPONSORED_PAGE' && (
                                        <div className="space-y-2">
                                            <Label htmlFor="sp-cat">{t.categoryLabel}</Label>
                                            <Select value={category} onValueChange={setCategory}>
                                                <SelectTrigger id="sp-cat">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {CATEGORIES.map((c) => (
                                                        <SelectItem key={c.value} value={c.value}>
                                                            {lang === 'id' ? c.id : c.en}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    )}
                                    <div className="space-y-2">
                                        <Label htmlFor="sp-date">{t.dateLabel}</Label>
                                        <Input id="sp-date" type="date" min={today} value={desiredDate} onChange={(e) => setDesiredDate(e.target.value)} />
                                    </div>
                                </div>

                                <div className="flex items-start gap-3 rounded-lg border p-3">
                                    <Checkbox id="sp-agree" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
                                    <Label htmlFor="sp-agree" className="cursor-pointer font-normal leading-snug">
                                        {t.agree(label)}
                                    </Label>
                                </div>

                                <DialogFooter>
                                    <Button type="submit" disabled={submitting || authState === 'loading'} className="w-full">
                                        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : t.submit}
                                    </Button>
                                </DialogFooter>
                            </form>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>
        </>
    )
}
