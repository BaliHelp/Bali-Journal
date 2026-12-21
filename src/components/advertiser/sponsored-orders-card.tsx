'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, Plus } from 'lucide-react'
import { useLang } from '@/lib/use-lang'
import { RevisionRequest } from '@/components/sponsored/revision-request'

interface SponsoredOrderRow {
    id: string
    orderNumber: string
    type: 'ADVERTORIAL' | 'PRESS_RELEASE' | 'SPONSORED_PAGE'
    status: string
    title: string
    finalTitle: string | null
    finalSlug: string | null
    rejectionReason: string | null
    revisionNotes: string | null
    desiredPublishDate: string | null
    createdAt: string
    invoice: { id: string; invoiceNumber: string; amount: number; status: string; rejectionReason: string | null } | null
}

const translations = {
    en: {
        title: 'Sponsored Content',
        desc: 'Advertorials, press releases and sponsored pages: status, final version and invoice.',
        newOrder: 'New sponsored order',
        empty: 'No sponsored orders yet.',
        types: { ADVERTORIAL: 'Advertorial', PRESS_RELEASE: 'Press Release', SPONSORED_PAGE: 'Sponsored Page' },
        status: {
            SUBMITTED: 'In verification',
            IN_PRODUCTION: 'Editor is writing',
            FINAL_SENT: 'Final version ready',
            REVISION_REQUESTED: 'Changes requested',
            PAID: 'Paid, scheduled',
            PUBLISHED: 'Published',
            REJECTED: 'Not accepted',
            CANCELLED: 'Cancelled',
        } as Record<string, string>,
        preview: 'View final version',
        pay: 'Pay invoice',
        uploadProof: 'Upload transfer proof',
        open: 'Open published page',
        publishOn: (d: string) => `Publish date: ${d}`,
        reason: 'Reason',
        yourRequest: 'Your requested changes',
        uploadFailed: 'Failed to upload payment proof',
    },
    id: {
        title: 'Konten Bersponsor',
        desc: 'Advertorial, rilis pers, dan halaman sponsor: status, versi final, dan invoice.',
        newOrder: 'Pesan konten bersponsor',
        empty: 'Belum ada pesanan konten bersponsor.',
        types: { ADVERTORIAL: 'Advertorial', PRESS_RELEASE: 'Rilis Pers', SPONSORED_PAGE: 'Halaman Sponsor' },
        status: {
            SUBMITTED: 'Sedang diverifikasi',
            IN_PRODUCTION: 'Sedang ditulis editor',
            FINAL_SENT: 'Versi final siap',
            REVISION_REQUESTED: 'Revisi diminta',
            PAID: 'Lunas, terjadwal',
            PUBLISHED: 'Terbit',
            REJECTED: 'Tidak diterima',
            CANCELLED: 'Dibatalkan',
        } as Record<string, string>,
        preview: 'Lihat versi final',
        pay: 'Bayar invoice',
        uploadProof: 'Upload bukti transfer',
        open: 'Buka halaman terbit',
        publishOn: (d: string) => `Tanggal terbit: ${d}`,
        reason: 'Alasan',
        yourRequest: 'Permintaan revisi Anda',
        uploadFailed: 'Gagal upload bukti transfer',
    },
}

function formatRupiah(amount: number) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

export function SponsoredOrdersCard() {
    const lang = useLang()
    const t = translations[lang]
    const [orders, setOrders] = useState<SponsoredOrderRow[] | null>(null)
    const [uploading, setUploading] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)

    const load = useCallback(async () => {
        const res = await fetch('/api/advertiser/sponsored')
        if (res.ok) setOrders((await res.json()).orders)
        else setOrders([])
    }, [])

    useEffect(() => {
        load().catch(() => setOrders([]))
    }, [load])

    async function uploadProof(invoiceId: string, file: File) {
        setUploading(invoiceId)
        setError(null)
        try {
            const fd = new FormData()
            fd.append('file', file)
            const res = await fetch(`/api/advertiser/invoices/${invoiceId}/proof`, { method: 'POST', body: fd })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || t.uploadFailed)
            await load()
        } catch (err) {
            setError(err instanceof Error ? err.message : t.uploadFailed)
        } finally {
            setUploading(null)
        }
    }

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                    <CardTitle>{t.title}</CardTitle>
                    <CardDescription>{t.desc}</CardDescription>
                </div>
                <Button asChild size="sm" variant="outline">
                    <Link href="/ads#sponsored-content">
                        <Plus className="h-4 w-4 mr-1" />
                        {t.newOrder}
                    </Link>
                </Button>
            </CardHeader>
            <CardContent className="space-y-4">
                {error && <p className="text-sm text-destructive">{error}</p>}
                {orders === null ? (
                    <div className="flex justify-center py-6">
                        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                ) : orders.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">{t.empty}</p>
                ) : (
                    orders.map((order) => {
                        const inv = order.invoice
                        const awaitingPayment = order.status === 'FINAL_SENT' && inv && (inv.status === 'UNPAID' || inv.status === 'REJECTED')
                        const publicPath =
                            order.status === 'PUBLISHED' && order.finalSlug
                                ? order.type === 'SPONSORED_PAGE'
                                    ? `/partner/${order.finalSlug}`
                                    : `/article/${order.finalSlug}`
                                : null
                        return (
                            <div key={order.id} className="rounded-lg border p-4 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <p className="font-medium">{order.finalTitle || order.title}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {order.orderNumber} · {t.types[order.type]}
                                            {order.desiredPublishDate && <> · {t.publishOn(order.desiredPublishDate.slice(0, 10))}</>}
                                        </p>
                                    </div>
                                    <Badge variant={order.status === 'PUBLISHED' ? 'default' : order.status === 'REJECTED' || order.status === 'CANCELLED' ? 'destructive' : 'secondary'}>
                                        {t.status[order.status] || order.status}
                                    </Badge>
                                </div>

                                {order.rejectionReason && (order.status === 'REJECTED' || order.status === 'CANCELLED') && (
                                    <p className="text-sm text-destructive">{t.reason}: {order.rejectionReason}</p>
                                )}
                                {order.status === 'REVISION_REQUESTED' && order.revisionNotes && (
                                    <p className="text-sm text-muted-foreground">{t.yourRequest}: {order.revisionNotes}</p>
                                )}
                                {inv && (
                                    <p className="text-sm">
                                        Invoice{' '}
                                        <Link href={`/invoice/${inv.id}`} className="font-mono text-primary underline underline-offset-2">
                                            {inv.invoiceNumber}
                                        </Link>{' '}
                                        · {formatRupiah(inv.amount)} · {inv.status}
                                        {inv.status === 'REJECTED' && inv.rejectionReason && <span className="text-destructive"> ({inv.rejectionReason})</span>}
                                    </p>
                                )}

                                <div className="flex flex-wrap gap-2">
                                    {['FINAL_SENT', 'REVISION_REQUESTED', 'PAID', 'PUBLISHED'].includes(order.status) && (
                                        <Button asChild size="sm" variant="outline">
                                            <Link href={`/sponsored/preview/${order.id}`}>{t.preview}</Link>
                                        </Button>
                                    )}
                                    {awaitingPayment && inv && (
                                        <>
                                            <Button asChild size="sm">
                                                <Link href={`/invoice/${inv.id}`}>{t.pay}</Link>
                                            </Button>
                                            <input
                                                type="file"
                                                accept="image/*,application/pdf"
                                                className="hidden"
                                                id={`sp-proof-${inv.id}`}
                                                disabled={uploading !== null}
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0]
                                                    if (f) uploadProof(inv.id, f)
                                                    e.target.value = ''
                                                }}
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={uploading !== null}
                                                onClick={() => document.getElementById(`sp-proof-${inv.id}`)?.click()}
                                            >
                                                {uploading === inv.id ? <Loader2 className="h-4 w-4 animate-spin" /> : t.uploadProof}
                                            </Button>
                                        </>
                                    )}
                                    {publicPath && (
                                        <Button asChild size="sm" variant="outline">
                                            <Link href={publicPath}>{t.open}</Link>
                                        </Button>
                                    )}
                                </div>
                                {awaitingPayment && <RevisionRequest orderId={order.id} onDone={load} />}
                            </div>
                        )
                    })
                )}
            </CardContent>
        </Card>
    )
}
