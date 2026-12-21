import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth/session'
import { Button } from '@/components/ui/button'
import { SponsoredContentView } from '@/components/sponsored/sponsored-content-view'
import { RevisionRequest } from '@/components/sponsored/revision-request'
import { formatRupiah } from '@/lib/notify'
import { sponsoredPublicPath } from '@/lib/sponsored/workflow'

// The client's (and staff's) view of the final version before it is paid and
// published. Only the order's owner and staff can open it.

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } }

const STATUS_TEXT: Record<string, string> = {
    SUBMITTED: 'Your brief is waiting for verification.',
    IN_PRODUCTION: 'Our editor is writing the final version.',
    FINAL_SENT: 'Final version ready. Pay the invoice to publish it, or request changes.',
    REVISION_REQUESTED: 'You requested changes. Our editor is updating the final version.',
    PAID: 'Paid. It will be published on the agreed date.',
    PUBLISHED: 'Published.',
    REJECTED: 'This brief was not accepted.',
    CANCELLED: 'This order was cancelled.',
}

export default async function SponsoredPreviewPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const session = await getSession()
    if (!session) redirect("/login")

    const order = await db.sponsoredOrder.findUnique({
        where: { id },
        include: { advertiser: { select: { userId: true, companyName: true } }, invoice: true },
    })
    const isStaff = session.role === 'ADMIN' || session.role === 'EDITOR'
    if (!order || (!isStaff && order.advertiser.userId !== session.id)) notFound()

    const isOwner = order.advertiser.userId === session.id
    const canAct = isOwner && order.status === 'FINAL_SENT' && order.invoice && order.invoice.status !== 'PAID' && order.invoice.status !== 'VERIFYING'
    const publicPath = order.status === 'PUBLISHED' ? sponsoredPublicPath(order) : null

    return (
        <div className="py-8">
            <div className="container mx-auto px-4 max-w-3xl">
                <div className="mb-8 rounded-lg border bg-muted/40 p-4 space-y-3">
                    <p className="text-sm font-semibold">
                        Preview, order {order.orderNumber}
                        {order.status !== 'PUBLISHED' && <span className="font-normal text-muted-foreground"> (not published)</span>}
                    </p>
                    <p className="text-sm text-muted-foreground">{STATUS_TEXT[order.status] || order.status}</p>
                    {order.invoice && (
                        <p className="text-sm">
                            Invoice {order.invoice.invoiceNumber}: <strong>{formatRupiah(order.invoice.amount)}</strong> ({order.invoice.status})
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {canAct && order.invoice && (
                            <Button asChild>
                                <Link href={`/invoice/${order.invoice.id}`}>Approve and pay</Link>
                            </Button>
                        )}
                        {publicPath && (
                            <Button asChild variant="outline">
                                <Link href={publicPath}>Open published page</Link>
                            </Button>
                        )}
                        <Button asChild variant="ghost">
                            <Link href={isStaff && !isOwner ? '/admin?tab=sponsored' : '/advertiser'}>Back to dashboard</Link>
                        </Button>
                    </div>
                    {canAct && <RevisionRequest orderId={order.id} />}
                </div>

                {order.finalTitle && order.finalContent ? (
                    <SponsoredContentView
                        data={{
                            type: order.type,
                            sponsorName: order.advertiser.companyName,
                            title: order.finalTitle,
                            excerpt: order.finalExcerpt,
                            content: order.finalContent,
                            imageUrl: order.finalImageUrl,
                        }}
                    />
                ) : (
                    <p className="text-center text-muted-foreground py-16">The final version is not ready yet.</p>
                )}
            </div>
        </div>
    )
}
