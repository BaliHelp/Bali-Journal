import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdvertiser } from '@/lib/ads/auth'
import { storeProofFile } from '@/lib/ads/media'
import { formatRupiah, notifyAdmin, siteLink } from '@/lib/notify'
import { notPayableReason } from '@/lib/payments/payable'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdvertiser()
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const invoice = await db.invoice.findUnique({ where: { id } })

  if (!invoice || invoice.advertiserId !== ctx.advertiser.id) {
    return NextResponse.json({ error: 'Invoice tidak ditemukan' }, { status: 404 })
  }

  if (invoice.status !== 'UNPAID' && invoice.status !== 'REJECTED') {
    return NextResponse.json({ error: 'Invoice ini tidak bisa diupload ulang buktinya' }, { status: 400 })
  }
  const blocked = await notPayableReason(invoice)
  if (blocked) {
    return NextResponse.json({ error: blocked }, { status: 400 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'File bukti transfer wajib diupload' }, { status: 400 })
    }

    const stored = await storeProofFile(file, invoice.invoiceNumber)
    if ('error' in stored) {
      return NextResponse.json({ error: stored.error }, { status: 400 })
    }

    // Not if an online payment arrived while the file was uploading.
    const saved = await db.invoice.updateMany({
      where: { id: invoice.id, status: { in: ['UNPAID', 'REJECTED'] } },
      data: {
        proofUrl: stored.url,
        status: 'VERIFYING',
        rejectionReason: null,
      },
    })
    if (saved.count === 0) {
      return NextResponse.json({ error: 'Invoice ini sudah dibayar' }, { status: 409 })
    }
    const updated = await db.invoice.findUnique({ where: { id: invoice.id } })

    await notifyAdmin({
      subject: `Payment proof uploaded: ${invoice.invoiceNumber}`,
      intro: 'A client uploaded a bank transfer proof. Check it and mark the invoice as paid or rejected.',
      rows: [
        ['Invoice', invoice.invoiceNumber],
        ['Client', ctx.advertiser.companyName],
        ['Amount', formatRupiah(invoice.amount)],
        ['Proof', stored.url],
      ],
      link: { label: 'Verify in Admin Dashboard', href: siteLink('/admin?tab=invoices') },
      replyTo: ctx.user.email,
    })

    return NextResponse.json({ invoice: updated })
  } catch (error) {
    console.error('Upload proof error:', error)
    return NextResponse.json({ error: 'Gagal upload bukti transfer' }, { status: 500 })
  }
}
