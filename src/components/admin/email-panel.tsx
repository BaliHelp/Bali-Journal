'use client'

import { useEffect, useMemo, useState } from 'react'
import {
    AlertTriangle, Archive, ArchiveRestore, Inbox, Loader2, Mail, MailOpen, Paperclip,
    PenSquare, RefreshCw, Search, Send, ShieldAlert, Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'

// Admin Dashboard -> Email. Two sources in one mailbox:
// - Contact Form submissions (/api/admin/contact-submissions)
// - real email (/api/admin/emails): mail received on info@/contact@ via the
//   Cloudflare Email Worker, and mail sent from this panel via Resend.

type Folder = 'inbox' | 'contact' | 'sent' | 'spam' | 'archive'
type BulkAction = 'read' | 'unread' | 'archive' | 'spam' | 'inbox' | 'delete'

interface ContactItem {
    id: string
    name: string
    email: string
    subject: string
    message: string
    status: string
    replyMessage: string | null
    repliedBy: string | null
    repliedAt: string | null
    createdAt: string
}

interface MailItem {
    id: string
    direction: 'INBOUND' | 'OUTBOUND'
    status: string
    fromEmail: string
    fromName: string | null
    toEmail: string
    ccEmail: string | null
    subject: string
    preview: string
    attachmentCount: number
    sentBy: string | null
    error: string | null
    createdAt: string
}

interface MailDetail extends Omit<MailItem, 'preview'> {
    textBody: string | null
    htmlBody: string | null
    replyTo: string | null
    messageId: string | null
}

type Row = { kind: 'contact'; key: string; item: ContactItem } | { kind: 'mail'; key: string; item: MailItem }

const FOLDERS: { value: Folder; label: string; icon: typeof Inbox }[] = [
    { value: 'inbox', label: 'Kotak Masuk', icon: Inbox },
    { value: 'contact', label: 'Form Kontak', icon: Mail },
    { value: 'sent', label: 'Terkirim', icon: Send },
    { value: 'spam', label: 'Spam', icon: ShieldAlert },
    { value: 'archive', label: 'Arsip', icon: Archive },
]

const ACTIVE = ['UNREAD', 'READ', 'REPLIED']

function folderOf(row: Row): Folder {
    const status = row.item.status
    if (row.kind === 'mail' && row.item.direction === 'OUTBOUND') return 'sent'
    if (status === 'SPAM') return 'spam'
    if (status === 'ARCHIVED') return 'archive'
    return row.kind === 'contact' ? 'contact' : 'inbox'
}

function senderLabel(row: Row): string {
    if (row.kind === 'contact') return row.item.name
    if (row.item.direction === 'OUTBOUND') return `Ke: ${row.item.toEmail}`
    return row.item.fromName || row.item.fromEmail
}

function previewOf(row: Row): string {
    return row.kind === 'contact' ? row.item.message.slice(0, 160) : row.item.preview
}

function formatDate(value: string): string {
    return new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Inbound HTML is shown in a sandboxed iframe (no scripts, no forms, no same-origin); remote images stay blocked until asked for, so tracking pixels don't fire on open. */
function emailDocument(html: string, allowImages: boolean): string {
    const imgSrc = allowImages ? 'img-src * data: cid:;' : 'img-src data: cid:;'
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; ${imgSrc} style-src 'unsafe-inline'; font-src data:"><base target="_blank"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#18181b;background:#fff;margin:12px;word-wrap:break-word}</style></head><body>${html}</body></html>`
}

async function postJson(url: string, body: unknown) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.details ? `${data.error}: ${data.details}` : data.error || `HTTP ${res.status}`)
    return data
}

export function EmailPanel() {
    const { toast } = useToast()
    const notifyError = (message: string) => toast({ title: 'Gagal', description: message, variant: 'destructive' })
    const notifySuccess = (message: string) => toast({ title: 'Berhasil', description: message })

    const [contacts, setContacts] = useState<ContactItem[]>([])
    const [mails, setMails] = useState<MailItem[]>([])
    const [senders, setSenders] = useState<string[]>([])
    const [inboundConfigured, setInboundConfigured] = useState(true)
    const [mailboxError, setMailboxError] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [canDelete, setCanDelete] = useState(false)

    const [folder, setFolder] = useState<Folder>('inbox')
    const [search, setSearch] = useState('')
    const [checked, setChecked] = useState<Set<string>>(new Set())
    const [selectedKey, setSelectedKey] = useState<string | null>(null)
    const [detail, setDetail] = useState<MailDetail | null>(null)
    const [detailLoading, setDetailLoading] = useState(false)
    const [showHtml, setShowHtml] = useState(true)
    const [allowImages, setAllowImages] = useState(false)

    const [replyText, setReplyText] = useState('')
    const [replyFrom, setReplyFrom] = useState('')
    const [sending, setSending] = useState(false)
    const [bulkBusy, setBulkBusy] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)

    const [composeOpen, setComposeOpen] = useState(false)
    const [compose, setCompose] = useState({ from: '', to: '', cc: '', subject: '', message: '' })

    async function load() {
        const [contactRes, mailRes, sessionRes] = await Promise.allSettled([
            fetch('/api/admin/contact-submissions').then((r) => r.json()),
            fetch('/api/admin/emails').then(async (r) => {
                const data = await r.json().catch(() => ({}))
                if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`)
                return data
            }),
            fetch('/api/auth/session').then((r) => r.json()),
        ])
        if (contactRes.status === 'fulfilled' && Array.isArray(contactRes.value.submissions)) setContacts(contactRes.value.submissions)
        if (mailRes.status === 'fulfilled') {
            setMails(Array.isArray(mailRes.value.messages) ? mailRes.value.messages : [])
            const list: string[] = Array.isArray(mailRes.value.senders) ? mailRes.value.senders : []
            setSenders(list)
            setReplyFrom((current) => current || list[0] || '')
            setCompose((c) => (c.from ? c : { ...c, from: list[0] || '' }))
            setInboundConfigured(!!mailRes.value.inboundConfigured)
            setMailboxError(null)
        } else {
            setMailboxError('Kotak email belum siap (tabel email_messages belum dibuat di database). Form Kontak tetap bisa dipakai.')
        }
        if (sessionRes.status === 'fulfilled') setCanDelete(sessionRes.value?.user?.role === 'ADMIN')
        setLoading(false)
    }

    useEffect(() => {
        load()
    }, [])

    const rows: Row[] = useMemo(() => {
        const all: Row[] = [
            ...contacts.map((item): Row => ({ kind: 'contact', key: `contact:${item.id}`, item })),
            ...mails.map((item): Row => ({ kind: 'mail', key: `mail:${item.id}`, item })),
        ]
        return all.sort((a, b) => new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime())
    }, [contacts, mails])

    const counts = useMemo(() => {
        const c: Record<Folder, { total: number; unread: number }> = {
            inbox: { total: 0, unread: 0 }, contact: { total: 0, unread: 0 }, sent: { total: 0, unread: 0 },
            spam: { total: 0, unread: 0 }, archive: { total: 0, unread: 0 },
        }
        for (const row of rows) {
            const f = folderOf(row)
            c[f].total++
            if (row.item.status === 'UNREAD') c[f].unread++
        }
        return c
    }, [rows])

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase()
        return rows.filter((row) => {
            if (folderOf(row) !== folder) return false
            if (!q) return true
            const hay = row.kind === 'contact'
                ? `${row.item.name} ${row.item.email} ${row.item.subject} ${row.item.message}`
                : `${row.item.fromName || ''} ${row.item.fromEmail} ${row.item.toEmail} ${row.item.subject} ${row.item.preview}`
            return hay.toLowerCase().includes(q)
        })
    }, [rows, folder, search])

    const selected = rows.find((r) => r.key === selectedKey) || null

    function switchFolder(next: Folder) {
        setFolder(next)
        setChecked(new Set())
        setSelectedKey(null)
        setDetail(null)
    }

    function patchLocal(kind: 'contact' | 'mail', ids: string[], status: string | null) {
        const idSet = new Set(ids)
        if (kind === 'contact') {
            setContacts((prev) => (status === null ? prev.filter((c) => !idSet.has(c.id)) : prev.map((c) => (idSet.has(c.id) ? { ...c, status } : c))))
        } else {
            setMails((prev) => (status === null ? prev.filter((m) => !idSet.has(m.id)) : prev.map((m) => (idSet.has(m.id) ? { ...m, status } : m))))
        }
    }

    async function openRow(row: Row) {
        setSelectedKey(row.key)
        setReplyText('')
        setAllowImages(false)
        setShowHtml(true)
        setDetail(null)
        if (row.kind === 'contact') {
            if (row.item.status === 'UNREAD') {
                fetch(`/api/admin/contact-submissions/${row.item.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: 'READ' }),
                }).then((res) => res.ok && patchLocal('contact', [row.item.id], 'READ'))
            }
            return
        }
        setDetailLoading(true)
        try {
            const res = await fetch(`/api/admin/emails/${row.item.id}`)
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Gagal membuka email')
            setDetail(data.message)
            if (row.item.status === 'UNREAD') patchLocal('mail', [row.item.id], 'READ')
        } catch (err) {
            notifyError(err instanceof Error ? err.message : 'Gagal membuka email')
        } finally {
            setDetailLoading(false)
        }
    }

    async function runBulk(action: BulkAction, keys: string[]) {
        if (keys.length === 0) return
        const contactIds = keys.filter((k) => k.startsWith('contact:')).map((k) => k.slice(8))
        const mailIds = keys.filter((k) => k.startsWith('mail:')).map((k) => k.slice(5))
        const status = action === 'delete' ? null : { read: 'READ', unread: 'UNREAD', archive: 'ARCHIVED', spam: 'SPAM', inbox: 'READ' }[action]
        setBulkBusy(true)
        try {
            if (contactIds.length) {
                await postJson('/api/admin/contact-submissions/bulk', { ids: contactIds, action })
                patchLocal('contact', contactIds, status)
            }
            if (mailIds.length) {
                await postJson('/api/admin/emails/bulk', { ids: mailIds, action })
                patchLocal('mail', mailIds, status)
            }
            setChecked(new Set())
            if (selectedKey && keys.includes(selectedKey) && (action === 'delete' || action === 'archive' || action === 'spam' || action === 'inbox')) {
                setSelectedKey(null)
                setDetail(null)
            }
            const verb = { read: 'ditandai dibaca', unread: 'ditandai belum dibaca', archive: 'diarsipkan', spam: 'dipindah ke Spam', inbox: 'dikembalikan', delete: 'dihapus permanen' }[action]
            notifySuccess(`${keys.length} pesan ${verb}.`)
        } catch (err) {
            notifyError(err instanceof Error ? err.message : 'Aksi gagal')
        } finally {
            setBulkBusy(false)
        }
    }

    async function sendReply() {
        if (!selected || !replyText.trim()) return
        setSending(true)
        try {
            if (selected.kind === 'contact') {
                const data = await postJson(`/api/admin/contact-submissions/${selected.item.id}/reply`, { message: replyText })
                setContacts((prev) => prev.map((c) => (c.id === selected.item.id ? data.submission : c)))
            } else {
                if (!detail) return
                const to = detail.replyTo || detail.fromEmail
                const subject = /^re:/i.test(detail.subject) ? detail.subject : `Re: ${detail.subject}`
                const data = await postJson('/api/admin/emails/send', { from: replyFrom, to, subject, message: replyText, replyToId: detail.id })
                setMails((prev) => [{ ...data.message, preview: replyText.slice(0, 160) }, ...prev.map((m) => (m.id === detail.id ? { ...m, status: 'REPLIED' } : m))])
                setDetail({ ...detail, status: 'REPLIED' })
            }
            setReplyText('')
            notifySuccess('Balasan terkirim!')
        } catch (err) {
            notifyError(err instanceof Error ? err.message : 'Gagal mengirim balasan')
        } finally {
            setSending(false)
        }
    }

    async function sendCompose() {
        setSending(true)
        try {
            const data = await postJson('/api/admin/emails/send', compose)
            setMails((prev) => [{ ...data.message, preview: compose.message.slice(0, 160) }, ...prev])
            setComposeOpen(false)
            setCompose((c) => ({ from: c.from, to: '', cc: '', subject: '', message: '' }))
            notifySuccess(`Email terkirim ke ${compose.to}`)
        } catch (err) {
            notifyError(err instanceof Error ? err.message : 'Gagal mengirim email')
        } finally {
            setSending(false)
        }
    }

    function openCompose(prefill?: Partial<typeof compose>) {
        setCompose((c) => ({ from: c.from || senders[0] || '', to: '', cc: '', subject: '', message: '', ...prefill }))
        setComposeOpen(true)
    }

    const checkedKeys = Array.from(checked).filter((k) => visible.some((r) => r.key === k))
    const allChecked = visible.length > 0 && checkedKeys.length === visible.length
    const inTrashFolder = folder === 'spam' || folder === 'archive'

    return (
        <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <Mail className="h-5 w-5" /> Email
                    </CardTitle>
                    <CardDescription className="mt-1.5">
                        Email masuk ke info@ / contact@, pesan Form Kontak, dan email terkirim. Dikirim lewat Resend; balasan pembaca kembali ke sini dan ke Gmail.
                    </CardDescription>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => { setLoading(true); load() }} disabled={loading}>
                        <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Muat ulang
                    </Button>
                    <Button size="sm" onClick={() => openCompose()} disabled={!!mailboxError || senders.length === 0}>
                        <PenSquare className="h-4 w-4 mr-2" /> Tulis Email
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {mailboxError && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" /> {mailboxError}
                    </div>
                )}
                {!mailboxError && !inboundConfigured && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                        Email masuk belum tersambung ke panel (INBOUND_EMAIL_SECRET kosong). Email ke info@ / contact@ tetap diteruskan ke Gmail. Langkahnya ada di cloudflare/email-worker/README.md.
                    </div>
                )}

                {/* Folders */}
                <div className="flex flex-wrap gap-2">
                    {FOLDERS.map(({ value, label, icon: Icon }) => {
                        const count = counts[value]
                        const badge = value === 'inbox' || value === 'contact' ? count.unread : value === 'spam' ? count.total : 0
                        return (
                            <Button key={value} variant={folder === value ? 'default' : 'outline'} size="sm" onClick={() => switchFolder(value)}>
                                <Icon className="h-4 w-4 mr-2" /> {label}
                                {badge > 0 && <Badge variant="secondary" className="ml-2 px-1.5">{badge}</Badge>}
                            </Button>
                        )
                    })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4">
                    {/* List */}
                    <div className="border rounded-lg flex flex-col min-h-[300px]">
                        <div className="p-2 border-b space-y-2">
                            <div className="relative">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari pengirim, subjek, isi..." className="pl-8 h-9" />
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <Checkbox
                                    checked={allChecked}
                                    onCheckedChange={(value) => setChecked(value ? new Set(visible.map((r) => r.key)) : new Set())}
                                    aria-label="Pilih semua"
                                    disabled={visible.length === 0 || folder === 'sent'}
                                />
                                <span className="text-xs text-muted-foreground mr-auto">{checkedKeys.length ? `${checkedKeys.length} dipilih` : `${visible.length} pesan`}</span>
                                {checkedKeys.length > 0 && folder !== 'sent' && (
                                    <>
                                        {!inTrashFolder && (
                                            <>
                                                <Button variant="ghost" size="sm" className="h-7 px-2" title="Tandai dibaca" disabled={bulkBusy} onClick={() => runBulk('read', checkedKeys)}><MailOpen className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="sm" className="h-7 px-2" title="Arsipkan" disabled={bulkBusy} onClick={() => runBulk('archive', checkedKeys)}><Archive className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="sm" className="h-7 px-2" title="Tandai spam" disabled={bulkBusy} onClick={() => runBulk('spam', checkedKeys)}><ShieldAlert className="h-4 w-4" /></Button>
                                            </>
                                        )}
                                        {inTrashFolder && (
                                            <Button variant="ghost" size="sm" className="h-7 px-2" title="Kembalikan ke kotak masuk" disabled={bulkBusy} onClick={() => runBulk('inbox', checkedKeys)}><ArchiveRestore className="h-4 w-4" /></Button>
                                        )}
                                        {canDelete && (
                                            <Button variant="ghost" size="sm" className="h-7 px-2 text-red-500" title="Hapus permanen" disabled={bulkBusy} onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /></Button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                        <div className="divide-y overflow-y-auto max-h-[600px]">
                            {loading && rows.length === 0 ? (
                                <div className="flex items-center justify-center py-12 text-muted-foreground">
                                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Memuat...
                                </div>
                            ) : visible.length === 0 ? (
                                <p className="text-center py-12 text-muted-foreground text-sm">Tidak ada pesan di folder ini.</p>
                            ) : (
                                visible.map((row) => (
                                    <div key={row.key} className={`flex gap-2 p-3 hover:bg-muted transition-colors ${selectedKey === row.key ? 'bg-muted' : ''}`}>
                                        {folder !== 'sent' && (
                                            <Checkbox
                                                className="mt-0.5"
                                                checked={checked.has(row.key)}
                                                onCheckedChange={(value) => setChecked((prev) => {
                                                    const next = new Set(prev)
                                                    if (value) next.add(row.key)
                                                    else next.delete(row.key)
                                                    return next
                                                })}
                                                aria-label="Pilih pesan"
                                            />
                                        )}
                                        <button type="button" onClick={() => openRow(row)} className="flex-1 min-w-0 text-left">
                                            <div className="flex items-center justify-between gap-2 mb-0.5">
                                                <p className={`text-sm truncate ${row.item.status === 'UNREAD' ? 'font-semibold' : 'font-medium'}`}>{senderLabel(row)}</p>
                                                <span className="text-[11px] text-muted-foreground shrink-0">{formatDate(row.item.createdAt)}</span>
                                            </div>
                                            <p className={`text-xs truncate ${row.item.status === 'UNREAD' ? 'text-foreground' : 'text-muted-foreground'}`}>{row.item.subject}</p>
                                            <p className="text-xs text-muted-foreground truncate">{previewOf(row)}</p>
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {row.item.status === 'UNREAD' && <Badge className="bg-blue-500 h-5 px-1.5 text-[10px]">Baru</Badge>}
                                                {row.item.status === 'REPLIED' && <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">Dibalas</Badge>}
                                                {row.item.status === 'FAILED' && <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">Gagal</Badge>}
                                                {(folder === 'spam' || folder === 'archive') && (
                                                    <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{row.kind === 'contact' ? 'Form Kontak' : 'Email'}</Badge>
                                                )}
                                                {row.kind === 'mail' && row.item.attachmentCount > 0 && (
                                                    <Badge variant="outline" className="h-5 px-1.5 text-[10px]"><Paperclip className="h-3 w-3 mr-0.5" />{row.item.attachmentCount}</Badge>
                                                )}
                                            </div>
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Detail + reply */}
                    <div className="min-w-0">
                        {!selected ? (
                            <div className="flex items-center justify-center h-full py-24 text-muted-foreground text-sm">
                                Pilih pesan di sebelah kiri untuk membaca &amp; membalas.
                            </div>
                        ) : selected.kind === 'contact' ? (
                            <div className="space-y-4">
                                <div>
                                    <h3 className="text-lg font-semibold break-words">{selected.item.subject}</h3>
                                    <p className="text-sm text-muted-foreground break-all">Dari: {selected.item.name} &lt;{selected.item.email}&gt; · Form Kontak</p>
                                    <p className="text-xs text-muted-foreground">{formatDate(selected.item.createdAt)}</p>
                                </div>
                                <div className="p-4 bg-muted/30 rounded-lg text-sm whitespace-pre-wrap break-words">{selected.item.message}</div>
                                {selected.item.replyMessage && (
                                    <div className="p-4 border rounded-lg bg-green-500/10">
                                        <p className="text-xs font-medium mb-1 text-muted-foreground">
                                            Dibalas oleh {selected.item.repliedBy}
                                            {selected.item.repliedAt && ` • ${formatDate(selected.item.repliedAt)}`}
                                        </p>
                                        <p className="text-sm whitespace-pre-wrap">{selected.item.replyMessage}</p>
                                    </div>
                                )}
                                <DetailActions row={selected} busy={bulkBusy} canDelete={canDelete} onAction={(a) => runBulk(a, [selected.key])} onDelete={() => { setChecked(new Set([selected.key])); setConfirmDelete(true) }} />
                                {selected.item.status !== 'SPAM' && (
                                    <ReplyBox label={`Balas ke ${selected.item.email}`} value={replyText} onChange={setReplyText} sending={sending} onSend={sendReply} />
                                )}
                            </div>
                        ) : detailLoading || !detail ? (
                            <div className="flex items-center justify-center py-24 text-muted-foreground">
                                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Membuka email...
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div>
                                    <h3 className="text-lg font-semibold break-words">{detail.subject}</h3>
                                    <p className="text-sm text-muted-foreground break-all">Dari: {detail.fromName ? `${detail.fromName} <${detail.fromEmail}>` : detail.fromEmail}</p>
                                    <p className="text-sm text-muted-foreground break-all">Kepada: {detail.toEmail}{detail.ccEmail ? ` · Cc: ${detail.ccEmail}` : ''}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {formatDate(detail.createdAt)}
                                        {detail.direction === 'OUTBOUND' && detail.sentBy ? ` · dikirim oleh ${detail.sentBy}` : ''}
                                    </p>
                                    {detail.status === 'FAILED' && detail.error && <p className="text-xs text-red-500 mt-1">Gagal terkirim: {detail.error}</p>}
                                    {detail.attachmentCount > 0 && (
                                        <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Paperclip className="h-3 w-3" /> {detail.attachmentCount} lampiran (buka di Gmail untuk mengunduh)</p>
                                    )}
                                </div>

                                {detail.htmlBody && (
                                    <div className="flex flex-wrap gap-2 text-xs">
                                        <Button variant="outline" size="sm" className="h-7" onClick={() => setShowHtml(!showHtml)}>{showHtml ? 'Tampilkan teks' : 'Tampilkan HTML'}</Button>
                                        {showHtml && !allowImages && (
                                            <Button variant="outline" size="sm" className="h-7" onClick={() => setAllowImages(true)}>Tampilkan gambar</Button>
                                        )}
                                    </div>
                                )}
                                {detail.htmlBody && showHtml ? (
                                    <iframe
                                        title="Isi email"
                                        sandbox=""
                                        srcDoc={emailDocument(detail.htmlBody, allowImages)}
                                        className="w-full h-[480px] rounded-lg border bg-white"
                                    />
                                ) : (
                                    <div className="p-4 bg-muted/30 rounded-lg text-sm whitespace-pre-wrap break-words max-h-[480px] overflow-y-auto">
                                        {detail.textBody || '(Tidak ada isi teks)'}
                                    </div>
                                )}

                                {detail.direction === 'INBOUND' && (
                                    <>
                                        <DetailActions row={selected} busy={bulkBusy} canDelete={canDelete} onAction={(a) => runBulk(a, [selected.key])} onDelete={() => { setChecked(new Set([selected.key])); setConfirmDelete(true) }} />
                                        {detail.status !== 'SPAM' && (
                                            <div className="space-y-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Label className="shrink-0">Balas ke {detail.replyTo || detail.fromEmail} dari</Label>
                                                    <Select value={replyFrom} onValueChange={setReplyFrom}>
                                                        <SelectTrigger className="h-8 w-[240px]"><SelectValue placeholder="Pilih alamat" /></SelectTrigger>
                                                        <SelectContent>
                                                            {senders.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <ReplyBox value={replyText} onChange={setReplyText} sending={sending} onSend={sendReply} />
                                            </div>
                                        )}
                                    </>
                                )}
                                {detail.direction === 'OUTBOUND' && (
                                    <Button variant="outline" size="sm" onClick={() => openCompose({ from: detail.fromEmail, to: detail.toEmail, cc: detail.ccEmail || '', subject: detail.subject, message: detail.textBody || '' })}>
                                        <PenSquare className="h-4 w-4 mr-2" /> Kirim ulang / edit
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </CardContent>

            {/* Compose */}
            <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Tulis Email</DialogTitle>
                        <DialogDescription>Dikirim lewat Resend. Balasan penerima masuk ke alamat pengirim yang dipilih.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <Label>Dari</Label>
                            <Select value={compose.from} onValueChange={(from) => setCompose((c) => ({ ...c, from }))}>
                                <SelectTrigger><SelectValue placeholder="Pilih alamat" /></SelectTrigger>
                                <SelectContent>
                                    {senders.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="compose-to">Kepada</Label>
                            <Input id="compose-to" value={compose.to} onChange={(e) => setCompose((c) => ({ ...c, to: e.target.value }))} placeholder="nama@contoh.com, pisahkan beberapa alamat dengan koma" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="compose-cc">Cc (opsional)</Label>
                            <Input id="compose-cc" value={compose.cc} onChange={(e) => setCompose((c) => ({ ...c, cc: e.target.value }))} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="compose-subject">Subjek</Label>
                            <Input id="compose-subject" value={compose.subject} onChange={(e) => setCompose((c) => ({ ...c, subject: e.target.value }))} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="compose-message">Pesan</Label>
                            <Textarea id="compose-message" rows={10} value={compose.message} onChange={(e) => setCompose((c) => ({ ...c, message: e.target.value }))} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setComposeOpen(false)}>Batal</Button>
                        <Button onClick={sendCompose} disabled={sending || !compose.from || !compose.to.trim() || !compose.subject.trim() || !compose.message.trim()}>
                            {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />} Kirim
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Permanent delete */}
            <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus {checkedKeys.length || 1} pesan permanen?</AlertDialogTitle>
                        <AlertDialogDescription>Pesan yang dihapus tidak bisa dikembalikan. Untuk menyimpan tapi menyembunyikannya, pakai Arsipkan.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700"
                            onClick={() => runBulk('delete', checkedKeys.length ? checkedKeys : selectedKey ? [selectedKey] : [])}
                        >
                            Hapus permanen
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    )
}

function DetailActions({ row, busy, canDelete, onAction, onDelete }: {
    row: Row
    busy: boolean
    canDelete: boolean
    onAction: (action: BulkAction) => void
    onDelete: () => void
}) {
    const status = row.item.status
    return (
        <div className="flex flex-wrap gap-2">
            {(status === 'SPAM' || status === 'ARCHIVED') ? (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction('inbox')}>
                    <ArchiveRestore className="h-4 w-4 mr-2" /> {status === 'SPAM' ? 'Bukan spam' : 'Kembalikan'}
                </Button>
            ) : (
                <>
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction('archive')}><Archive className="h-4 w-4 mr-2" /> Arsipkan</Button>
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction('spam')}><ShieldAlert className="h-4 w-4 mr-2" /> Spam</Button>
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction('unread')}><Mail className="h-4 w-4 mr-2" /> Tandai belum dibaca</Button>
                </>
            )}
            {canDelete && (
                <Button variant="outline" size="sm" className="text-red-500" disabled={busy} onClick={onDelete}><Trash2 className="h-4 w-4 mr-2" /> Hapus</Button>
            )}
        </div>
    )
}

function ReplyBox({ label, value, onChange, sending, onSend }: {
    label?: string
    value: string
    onChange: (value: string) => void
    sending: boolean
    onSend: () => void
}) {
    return (
        <div className="space-y-2">
            {label && <Label>{label}</Label>}
            <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={6} placeholder="Tulis balasan..." />
            <Button onClick={onSend} disabled={sending || !value.trim()}>
                {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Kirim Balasan
            </Button>
        </div>
    )
}
