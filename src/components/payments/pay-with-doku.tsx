'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { CreditCard, Loader2 } from 'lucide-react'

/**
 * "Bayar Online" button on the invoice page: opens DOKU Checkout (VA, QRIS,
 * e-wallet, card...). When DOKU sends the customer back (?payment=return),
 * it asks our server to check the status with DOKU so the page shows "Lunas"
 * without waiting for the notification.
 */
export function PayWithDoku({ invoiceId, returned, sandbox = false }: { invoiceId: string; returned: boolean; sandbox?: boolean }) {
    const router = useRouter()
    const [loading, setLoading] = useState(false)
    const [checking, setChecking] = useState(returned)
    const [error, setError] = useState<string | null>(null)
    const checked = useRef(false)

    useEffect(() => {
        if (!returned || checked.current) return
        checked.current = true
        fetch(`/api/invoices/${invoiceId}/doku/status`, { method: 'POST' })
            .then((res) => res.json())
            .then((data) => {
                if (data.status === 'PAID') router.refresh()
                else if (data.doku === 'PENDING') setError('Pembayaran belum kami terima. Jika sudah membayar, halaman ini akan diperbarui dalam beberapa menit.')
            })
            .catch(() => undefined)
            .finally(() => setChecking(false))
    }, [invoiceId, returned, router])

    async function pay() {
        setLoading(true)
        setError(null)
        try {
            const res = await fetch(`/api/invoices/${invoiceId}/doku`, { method: 'POST' })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.url) throw new Error(data.error || 'Gagal membuka halaman pembayaran')
            window.location.href = data.url
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal membuka halaman pembayaran')
            setLoading(false)
        }
    }

    return (
        <div className="space-y-2">
            <Button onClick={pay} disabled={loading || checking} size="lg" className="w-full sm:w-auto">
                {loading || checking ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CreditCard className="h-4 w-4 mr-2" />}
                {checking ? 'Memeriksa pembayaran...' : 'Bayar Online (DOKU)'}
            </Button>
            {sandbox && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    Mode uji (sandbox): hanya terlihat oleh tim. Pembayaran simulasi tetap menandai invoice ini lunas.
                </p>
            )}
            <p className="text-xs text-muted-foreground">Virtual Account, QRIS, e-wallet, atau kartu kredit. Diproses aman oleh DOKU.</p>
            {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
    )
}
