'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Eye, ExternalLink, Loader2, RefreshCw, Upload } from 'lucide-react'

// Admin -> Monetisasi -> Sponsored. The whole paid-content workflow:
// brief in -> internal verification -> editor writes the final version ->
// final + invoice to the client -> paid (DOKU or verified transfer) -> published.

type SponsoredType = 'ADVERTORIAL' | 'PRESS_RELEASE' | 'SPONSORED_PAGE'

interface Order {
    id: string
    orderNumber: string
    type: SponsoredType
    status: string
    title: string
    description: string
    references: string | null
    category: string | null
    desiredPublishDate: string | null
    reviewNotes: string | null
    rejectionReason: string | null
    finalTitle: string | null
    finalExcerpt: string | null
    finalContent: string | null
    finalImageUrl: string | null
    finalSlug: string | null
    finalSentAt: string | null
    revisionNotes: string | null
    publishedAt: string | null
    createdAt: string
    advertiser: { companyName: string; phone: string; user: { email: string; name: string | null } }
    invoice: { id: string; invoiceNumber: string; amount: number; status: string; paymentMethod: string | null } | null
    article: { slug: string } | null
}

interface PackageRow {
    type: SponsoredType
    label: string
    description: string
    price: number | null
}

const TYPE_LABEL: Record<SponsoredType, string> = {
    ADVERTORIAL: 'Advertorial',
    PRESS_RELEASE: 'Press Release',
    SPONSORED_PAGE: 'Sponsored Page',
}

const STATUS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
    SUBMITTED: { label: 'Perlu verifikasi', variant: 'secondary' },
    IN_PRODUCTION: { label: 'Produksi (editor)', variant: 'secondary' },
    REVISION_REQUESTED: { label: 'Klien minta revisi', variant: 'destructive' },
    FINAL_SENT: { label: 'Menunggu bayar', variant: 'outline' },
    PAID: { label: 'Lunas, terjadwal', variant: 'default' },
    PUBLISHED: { label: 'Terbit', variant: 'default' },
    REJECTED: { label: 'Ditolak', variant: 'destructive' },
    CANCELLED: { label: 'Dibatalkan', variant: 'destructive' },
}

const FILTERS: { value: string; label: string; statuses: string[] | null }[] = [
    { value: 'todo', label: 'Perlu tindakan', statuses: ['SUBMITTED', 'IN_PRODUCTION', 'REVISION_REQUESTED'] },
    { value: 'waiting', label: 'Menunggu bayar', statuses: ['FINAL_SENT'] },
    { value: 'done', label: 'Lunas / terbit', statuses: ['PAID', 'PUBLISHED'] },
    { value: 'closed', label: 'Ditolak / batal', statuses: ['REJECTED', 'CANCELLED'] },
    { value: 'all', label: 'Semua', statuses: null },
]

const CATEGORIES = ['LOCAL', 'TOURISM', 'INVESTMENT', 'JOBS', 'GOVERNMENT', 'INCIDENTS', 'OPINION']

function rupiah(amount: number) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

function dateText(value: string | null) {
    return value ? new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'
}

function parseRefs(value: string | null): string[] {
    if (!value) return []
    try {
        const parsed = JSON.parse(value)
        return Array.isArray(parsed) ? parsed.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)) : []
    } catch {
        return []
    }
}

function publicPath(order: Order): string | null {
    if (order.status !== 'PUBLISHED' || !order.finalSlug) return null
    return order.type === 'SPONSORED_PAGE' ? `/partner/${order.finalSlug}` : `/article/${order.finalSlug}`
}

export function SponsoredPanel() {
    const [orders, setOrders] = useState<Order[] | null>(null)
    const [packages, setPackages] = useState<PackageRow[]>([])
    const [filter, setFilter] = useState('todo')
    const [openId, setOpenId] = useState<string | null>(null)
    const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

    const load = useCallback(async () => {
        const [o, p] = await Promise.all([fetch('/api/admin/sponsored'), fetch('/api/admin/sponsored/packages')])
        if (o.ok) setOrders((await o.json()).orders)
        else setOrders([])
        if (p.ok) setPackages((await p.json()).packages)
    }, [])

    useEffect(() => {
        load().catch(() => setOrders([]))
    }, [load])

    const visible = useMemo(() => {
        const f = FILTERS.find((x) => x.value === filter)
        return (orders || []).filter((o) => !f?.statuses || f.statuses.includes(o.status))
    }, [orders, filter])

    const counts = useMemo(() => {
        const c: Record<string, number> = {}
        for (const f of FILTERS) c[f.value] = (orders || []).filter((o) => !f.statuses || f.statuses.includes(o.status)).length
        return c
    }, [orders])

    const current = orders?.find((o) => o.id === openId) || null

    return (
        <div className="space-y-6">
            {notice && (
                <Alert variant={notice.ok ? 'default' : 'destructive'}>
                    <AlertDescription>{notice.text}</AlertDescription>
                </Alert>
            )}

            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                    <div>
                        <CardTitle>Sponsored Content</CardTitle>
                        <CardDescription>
                            Advertorial, Press Release, dan Sponsored Page dari klien. Alur: verifikasi brief → editor menulis versi final →
                            kirim final + invoice → klien bayar → terbit otomatis.
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => load()}>
                        <RefreshCw className="h-4 w-4 mr-1" /> Muat ulang
                    </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                        {FILTERS.map((f) => (
                            <Button key={f.value} size="sm" variant={filter === f.value ? 'default' : 'outline'} onClick={() => setFilter(f.value)}>
                                {f.label}
                                <span className="ml-1.5 text-xs opacity-70">{counts[f.value] ?? 0}</span>
                            </Button>
                        ))}
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Order</TableHead>
                                <TableHead>Klien</TableHead>
                                <TableHead>Judul</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="hidden md:table-cell">Masuk</TableHead>
                                <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {orders === null ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                                        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                                    </TableCell>
                                </TableRow>
                            ) : visible.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                                        Tidak ada order di sini.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                visible.map((o) => (
                                    <TableRow key={o.id}>
                                        <TableCell className="text-xs">
                                            <p className="font-mono">{o.orderNumber}</p>
                                            <Badge variant="outline" className="mt-1 border-amber-300 bg-amber-50 text-amber-900">
                                                {TYPE_LABEL[o.type]}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-xs">
                                            {o.advertiser.companyName}
                                            <br />
                                            <span className="text-muted-foreground">{o.advertiser.user.email}</span>
                                        </TableCell>
                                        <TableCell className="max-w-xs">
                                            <p className="line-clamp-2 text-sm">{o.finalTitle || o.title}</p>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={STATUS[o.status]?.variant || 'outline'}>{STATUS[o.status]?.label || o.status}</Badge>
                                        </TableCell>
                                        <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{dateText(o.createdAt)}</TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" variant="outline" onClick={() => { setNotice(null); setOpenId(o.id) }}>
                                                <Eye className="h-4 w-4 mr-1" /> Buka
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <PackagePrices packages={packages} onSaved={(p, msg) => { setPackages(p); setNotice(msg) }} />

            <Dialog open={!!current} onOpenChange={(o) => !o && setOpenId(null)}>
                <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
                    {current && (
                        <OrderDetail
                            key={current.id + current.status}
                            order={current}
                            packagePrice={packages.find((p) => p.type === current.type)?.price ?? null}
                            onChanged={async (msg) => {
                                setNotice(msg)
                                await load()
                            }}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}

function PackagePrices({ packages, onSaved }: { packages: PackageRow[]; onSaved: (p: PackageRow[], msg: { ok: boolean; text: string }) => void }) {
    const [draft, setDraft] = useState<Record<string, { price: string; description: string }>>({})
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        const next: Record<string, { price: string; description: string }> = {}
        for (const p of packages) next[p.type] = { price: p.price != null ? String(p.price) : '', description: p.description }
        setDraft(next)
    }, [packages])

    async function save() {
        setSaving(true)
        try {
            const res = await fetch('/api/admin/sponsored/packages', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    packages: packages.map((p) => ({
                        type: p.type,
                        price: draft[p.type]?.price.trim() ? Math.round(Number(draft[p.type].price.replace(/\D/g, ''))) : null,
                        description: draft[p.type]?.description.trim() || null,
                    })),
                }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'Gagal menyimpan harga')
            onSaved(data.packages, { ok: true, text: 'Harga paket disimpan. Halaman /ads diperbarui dalam 1 menit.' })
        } catch (error) {
            onSaved(packages, { ok: false, text: error instanceof Error ? error.message : 'Gagal menyimpan harga' })
        } finally {
            setSaving(false)
        }
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>Harga Paket</CardTitle>
                <CardDescription>
                    Harga default per jenis, tampil di halaman /ads. Kosongkan untuk &quot;harga dikonfirmasi bersama versi final&quot;. Editor tetap bisa
                    mengubah nominal per invoice. Hanya Admin yang bisa menyimpan.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                    {packages.map((p) => (
                        <div key={p.type} className="space-y-2 rounded-lg border p-4">
                            <p className="font-semibold">{TYPE_LABEL[p.type]}</p>
                            <Label htmlFor={`price-${p.type}`}>Harga (Rp)</Label>
                            <Input
                                id={`price-${p.type}`}
                                inputMode="numeric"
                                placeholder="mis. 1500000"
                                value={draft[p.type]?.price ?? ''}
                                onChange={(e) => setDraft({ ...draft, [p.type]: { ...draft[p.type], price: e.target.value } })}
                            />
                            <Label htmlFor={`desc-${p.type}`}>Deskripsi di /ads</Label>
                            <Textarea
                                id={`desc-${p.type}`}
                                rows={4}
                                value={draft[p.type]?.description ?? ''}
                                onChange={(e) => setDraft({ ...draft, [p.type]: { ...draft[p.type], description: e.target.value } })}
                            />
                        </div>
                    ))}
                </div>
                <Button onClick={save} disabled={saving || packages.length === 0}>
                    {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Simpan harga
                </Button>
            </CardContent>
        </Card>
    )
}

function OrderDetail({
    order,
    packagePrice,
    onChanged,
}: {
    order: Order
    packagePrice: number | null
    onChanged: (msg: { ok: boolean; text: string }) => Promise<void>
}) {
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [reviewNotes, setReviewNotes] = useState(order.reviewNotes || '')
    const [rejectReason, setRejectReason] = useState('')
    const [form, setForm] = useState({
        finalTitle: order.finalTitle || order.title,
        finalExcerpt: order.finalExcerpt || '',
        finalContent: order.finalContent || '',
        finalImageUrl: order.finalImageUrl || '',
        finalSlug: order.finalSlug || '',
        category: order.category || 'LOCAL',
        desiredPublishDate: order.desiredPublishDate ? order.desiredPublishDate.slice(0, 10) : '',
        amount: order.invoice ? String(order.invoice.amount) : packagePrice != null ? String(packagePrice) : '',
    })
    const refs = parseRefs(order.references)
    const editable = ['IN_PRODUCTION', 'REVISION_REQUESTED', 'FINAL_SENT', 'PAID'].includes(order.status)
    const canSendFinal = ['IN_PRODUCTION', 'REVISION_REQUESTED', 'FINAL_SENT'].includes(order.status) && order.invoice?.status !== 'PAID' && order.invoice?.status !== 'VERIFYING'
    const live = publicPath(order)

    async function act(action: string, body: Record<string, unknown>, success: string, confirmText?: string) {
        if (confirmText && !confirm(confirmText)) return
        setBusy(action)
        setError(null)
        try {
            const res = await fetch(`/api/admin/sponsored/${order.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, ...body }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'Aksi gagal')
            await onChanged({ ok: true, text: success })
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Aksi gagal')
        } finally {
            setBusy(null)
        }
    }

    function draftBody() {
        return {
            finalTitle: form.finalTitle,
            finalExcerpt: form.finalExcerpt,
            finalContent: form.finalContent,
            finalImageUrl: form.finalImageUrl,
            finalSlug: form.finalSlug || undefined,
            ...(order.type !== 'SPONSORED_PAGE' ? { category: form.category } : {}),
            desiredPublishDate: form.desiredPublishDate || null,
        }
    }

    async function uploadImage(file: File) {
        setBusy('upload')
        setError(null)
        try {
            const fd = new FormData()
            fd.append('file', file)
            fd.append('label', `sponsored-${order.orderNumber}`)
            const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.url) throw new Error(data.error || 'Upload gagal')
            setForm((f) => ({ ...f, finalImageUrl: data.url }))
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Upload gagal')
        } finally {
            setBusy(null)
        }
    }

    const Spinner = ({ on }: { on: string }) => (busy === on ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null)

    return (
        <div className="space-y-6">
            <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base">{order.orderNumber}</span>
                    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900">{TYPE_LABEL[order.type]}</Badge>
                    <Badge variant={STATUS[order.status]?.variant || 'outline'}>{STATUS[order.status]?.label || order.status}</Badge>
                </DialogTitle>
                <DialogDescription>
                    {order.advertiser.companyName} · {order.advertiser.user.name || '-'} · {order.advertiser.user.email} · {order.advertiser.phone}
                </DialogDescription>
            </DialogHeader>

            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            {/* 1. Brief from the client */}
            <section className="space-y-2 rounded-lg border p-4">
                <h3 className="font-semibold">1. Brief dari klien</h3>
                <p className="font-medium">{order.title}</p>
                <p className="whitespace-pre-wrap text-sm">{order.description}</p>
                <div className="grid gap-2 text-sm sm:grid-cols-3">
                    <p><span className="text-muted-foreground">Kategori:</span> {order.category || '-'}</p>
                    <p><span className="text-muted-foreground">Ingin terbit:</span> {dateText(order.desiredPublishDate)}</p>
                    <p><span className="text-muted-foreground">Masuk:</span> {dateText(order.createdAt)}</p>
                </div>
                {refs.length > 0 && (
                    <div className="text-sm">
                        <p className="text-muted-foreground">Referensi (cek satu per satu):</p>
                        {refs.map((r) => (
                            <a key={r} href={r} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-blue-600 hover:underline">
                                {r}
                            </a>
                        ))}
                    </div>
                )}
            </section>

            {/* 2. Internal verification */}
            <section className="space-y-3 rounded-lg border p-4">
                <h3 className="font-semibold">2. Verifikasi internal</h3>
                {order.status === 'SUBMITTED' ? (
                    <>
                        <p className="text-sm text-muted-foreground">
                            Cek kebenaran klaim, legalitas usaha, dan referensi. Konten yang menyesatkan, melanggar hukum, atau merugikan pembaca harus ditolak.
                        </p>
                        <Label htmlFor="review-notes">Catatan internal (tidak dilihat klien)</Label>
                        <Textarea id="review-notes" rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
                        <div className="flex flex-wrap gap-2">
                            <Button disabled={!!busy} onClick={() => act('approve', { reviewNotes }, 'Brief disetujui, klien diberi tahu. Lanjut tulis versi final.')}>
                                <Spinner on="approve" /> Setujui, lanjut produksi
                            </Button>
                        </div>
                        <div className="space-y-2 border-t pt-3">
                            <Label htmlFor="reject-reason">Alasan penolakan (dikirim ke klien)</Label>
                            <Textarea id="reject-reason" rows={2} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
                            <Button
                                variant="destructive"
                                disabled={!!busy || rejectReason.trim().length < 5}
                                onClick={() => act('reject', { rejectionReason: rejectReason }, 'Brief ditolak, klien diberi tahu.', 'Tolak brief ini dan kirim alasan ke klien?')}
                            >
                                <Spinner on="reject" /> Tolak brief
                            </Button>
                        </div>
                    </>
                ) : (
                    <div className="text-sm space-y-1">
                        <p>{order.status === 'REJECTED' ? 'Ditolak.' : 'Sudah diverifikasi.'}</p>
                        {order.reviewNotes && <p className="text-muted-foreground">Catatan: {order.reviewNotes}</p>}
                        {order.rejectionReason && <p className="text-destructive">Alasan: {order.rejectionReason}</p>}
                    </div>
                )}
            </section>

            {/* 3. Final version by the editor */}
            {(editable || order.status === 'PUBLISHED') && (
                <section className="space-y-3 rounded-lg border p-4">
                    <h3 className="font-semibold">3. Versi final (editor)</h3>
                    {order.status === 'REVISION_REQUESTED' && order.revisionNotes && (
                        <Alert>
                            <AlertDescription>
                                <strong>Klien minta revisi:</strong> {order.revisionNotes}
                            </AlertDescription>
                        </Alert>
                    )}
                    {order.status === 'PUBLISHED' ? (
                        <p className="text-sm text-muted-foreground">
                            Sudah terbit. Perubahan setelah terbit dilakukan lewat menu Articles (advertorial/press release).
                        </p>
                    ) : (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="f-title">Judul final</Label>
                                <Input id="f-title" value={form.finalTitle} maxLength={200} onChange={(e) => setForm({ ...form, finalTitle: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="f-excerpt">Ringkasan (opsional, maks 400 karakter)</Label>
                                <Textarea id="f-excerpt" rows={2} maxLength={400} value={form.finalExcerpt} onChange={(e) => setForm({ ...form, finalExcerpt: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="f-content">Isi</Label>
                                <Textarea
                                    id="f-content"
                                    rows={14}
                                    className="font-mono text-sm"
                                    value={form.finalContent}
                                    onChange={(e) => setForm({ ...form, finalContent: e.target.value })}
                                    placeholder="Tulis isi final di sini..."
                                />
                                <p className="text-xs text-muted-foreground">
                                    Format: baris kosong = paragraf baru · <code>## Subjudul</code> · <code>- poin</code> · <code>&gt; kutipan</code> · <code>**tebal**</code> ·{' '}
                                    <code>*miring*</code> · <code>[teks link](https://...)</code>. HTML tidak dijalankan; link otomatis diberi rel=&quot;sponsored&quot;.
                                </p>
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                                <div className="space-y-2">
                                    <Label>Foto utama</Label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            id={`img-${order.id}`}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0]
                                                if (f) uploadImage(f)
                                                e.target.value = ''
                                            }}
                                        />
                                        <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => document.getElementById(`img-${order.id}`)?.click()}>
                                            {busy === 'upload' ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
                                            Upload
                                        </Button>
                                        {form.finalImageUrl && (
                                            <>
                                                <a href={form.finalImageUrl} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-blue-600 hover:underline">
                                                    lihat foto
                                                </a>
                                                <Button type="button" variant="ghost" size="sm" onClick={() => setForm({ ...form, finalImageUrl: '' })}>
                                                    hapus
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="f-slug">Slug URL (opsional)</Label>
                                    <Input
                                        id="f-slug"
                                        value={form.finalSlug}
                                        placeholder="otomatis dari judul"
                                        onChange={(e) => setForm({ ...form, finalSlug: e.target.value })}
                                    />
                                </div>
                                {order.type !== 'SPONSORED_PAGE' && (
                                    <div className="space-y-2">
                                        <Label>Kategori</Label>
                                        <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {CATEGORIES.map((c) => (
                                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                                <div className="space-y-2">
                                    <Label htmlFor="f-date">Tanggal terbit (kosong = segera setelah lunas)</Label>
                                    <Input id="f-date" type="date" value={form.desiredPublishDate} onChange={(e) => setForm({ ...form, desiredPublishDate: e.target.value })} />
                                </div>
                                {canSendFinal && (
                                    <div className="space-y-2">
                                        <Label htmlFor="f-amount">Nominal invoice (Rp)</Label>
                                        <Input
                                            id="f-amount"
                                            inputMode="numeric"
                                            value={form.amount}
                                            placeholder={packagePrice != null ? String(packagePrice) : 'Isi nominal'}
                                            onChange={(e) => setForm({ ...form, amount: e.target.value })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Harga paket: {packagePrice != null ? rupiah(packagePrice) : 'belum diatur'}. Boleh diubah untuk order ini.
                                        </p>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-2">
                                <Button variant="outline" disabled={!!busy} onClick={() => act('saveDraft', draftBody(), 'Draft disimpan.')}>
                                    <Spinner on="saveDraft" /> Simpan draft
                                </Button>
                                {order.finalContent && (
                                    <Button asChild variant="ghost">
                                        <Link href={`/sponsored/preview/${order.id}`} target="_blank">
                                            <ExternalLink className="h-4 w-4 mr-1" /> Preview (draft tersimpan)
                                        </Link>
                                    </Button>
                                )}
                                {canSendFinal && (
                                    <Button
                                        disabled={!!busy || !form.finalTitle.trim() || !form.finalContent.trim()}
                                        onClick={() => {
                                            const amount = Math.round(Number(form.amount.replace(/\D/g, '')))
                                            act(
                                                'sendFinal',
                                                { ...draftBody(), ...(amount > 0 ? { amount } : {}) },
                                                'Versi final + invoice dikirim ke klien.',
                                                `Kirim versi final dan invoice ${amount > 0 ? rupiah(amount) : ''} ke ${order.advertiser.user.email}?`,
                                            )
                                        }}
                                    >
                                        <Spinner on="sendFinal" /> {order.status === 'FINAL_SENT' ? 'Kirim ulang final + invoice' : 'Kirim final + invoice ke klien'}
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                </section>
            )}

            {/* 4. Payment and publication */}
            {(order.invoice || order.status === 'PUBLISHED') && (
                <section className="space-y-3 rounded-lg border p-4">
                    <h3 className="font-semibold">4. Pembayaran & penerbitan</h3>
                    {order.invoice && (
                        <p className="text-sm">
                            Invoice{' '}
                            <Link href={`/invoice/${order.invoice.id}`} target="_blank" className="font-mono text-primary underline">
                                {order.invoice.invoiceNumber}
                            </Link>{' '}
                            · {rupiah(order.invoice.amount)} · <strong>{order.invoice.status}</strong>
                            {order.invoice.paymentMethod && <> · {order.invoice.paymentMethod === 'DOKU' ? 'via DOKU' : 'transfer bank'}</>}
                        </p>
                    )}
                    {order.invoice?.status === 'VERIFYING' && (
                        <p className="text-sm text-muted-foreground">Klien sudah upload bukti transfer: verifikasi di tab Invoices.</p>
                    )}
                    {order.status === 'PAID' && (
                        <div className="space-y-2">
                            <p className="text-sm text-muted-foreground">
                                Lunas. Terbit otomatis {order.desiredPublishDate ? `pada ${dateText(order.desiredPublishDate)}` : 'dalam 10 menit'} (cron), atau terbitkan sekarang.
                            </p>
                            <Button disabled={!!busy} onClick={() => act('publish', {}, 'Konten diterbitkan.', 'Terbitkan sekarang?')}>
                                <Spinner on="publish" /> Terbitkan sekarang
                            </Button>
                        </div>
                    )}
                    {live && (
                        <Button asChild variant="outline">
                            <Link href={live} target="_blank">
                                <ExternalLink className="h-4 w-4 mr-1" /> Buka halaman terbit
                            </Link>
                        </Button>
                    )}
                </section>
            )}

            {!['PUBLISHED', 'PAID', 'CANCELLED', 'REJECTED'].includes(order.status) && (
                <div className="flex justify-end border-t pt-4">
                    <Button
                        variant="ghost"
                        className="text-destructive"
                        disabled={!!busy}
                        onClick={() => {
                            const reason = prompt('Alasan pembatalan (opsional, untuk catatan):')
                            if (reason === null) return
                            act('cancel', { reason }, 'Order dibatalkan.', 'Batalkan order ini? Invoice yang belum dibayar tidak bisa dibayar lagi.')
                        }}
                    >
                        <Spinner on="cancel" /> Batalkan order
                    </Button>
                </div>
            )}
        </div>
    )
}
