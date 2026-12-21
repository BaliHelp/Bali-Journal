'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, PencilLine } from 'lucide-react'

/** The client asks the editor for changes to the final version (before paying). */
export function RevisionRequest({ orderId, onDone }: { orderId: string; onDone?: () => void }) {
    const [open, setOpen] = useState(false)
    const [notes, setNotes] = useState('')
    const [loading, setLoading] = useState(false)
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

    async function submit() {
        setLoading(true)
        setMessage(null)
        try {
            const res = await fetch(`/api/advertiser/sponsored/${orderId}/revision`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ notes }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'Failed to send')
            setMessage({ ok: true, text: 'Sent. Our editor will update the final version and email you.' })
            setOpen(false)
            setNotes('')
            onDone?.()
        } catch (error) {
            setMessage({ ok: false, text: error instanceof Error ? error.message : 'Failed to send' })
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="space-y-2">
            {!open ? (
                <Button variant="outline" onClick={() => setOpen(true)}>
                    <PencilLine className="h-4 w-4 mr-2" />
                    Request changes
                </Button>
            ) : (
                <div className="space-y-2">
                    <Textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={4}
                        maxLength={5000}
                        placeholder="What should the editor change? Be as specific as you can."
                        disabled={loading}
                    />
                    <div className="flex gap-2">
                        <Button onClick={submit} disabled={loading || notes.trim().length < 5}>
                            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Send request
                        </Button>
                        <Button variant="ghost" onClick={() => setOpen(false)} disabled={loading}>
                            Cancel
                        </Button>
                    </div>
                </div>
            )}
            {message && <p className={`text-sm ${message.ok ? 'text-green-700' : 'text-destructive'}`}>{message.text}</p>}
        </div>
    )
}
