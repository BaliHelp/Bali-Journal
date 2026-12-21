import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth/session'
import { SPONSORED_TYPES } from '@/lib/sponsored/content'
import { getSponsoredPackages } from '@/lib/sponsored/packages'

const schema = z.object({
    packages: z
        .array(
            z.object({
                type: z.enum(SPONSORED_TYPES),
                price: z.number().int().min(0).max(1_000_000_000).nullable(),
                description: z.string().trim().max(500).nullable().optional(),
            }),
        )
        .max(SPONSORED_TYPES.length),
})

export async function GET() {
    const session = await getSession()
    if (!session || (session.role !== 'ADMIN' && session.role !== 'EDITOR')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ packages: await getSponsoredPackages() })
}

/** Package prices are an ADMIN decision. */
export async function PUT(req: NextRequest) {
    const session = await getSession()
    if (!session || session.role !== 'ADMIN') {
        return NextResponse.json({ error: 'Only an admin can change prices' }, { status: 401 })
    }
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })

    await db.$transaction(
        parsed.data.packages.map((p) =>
            db.sponsoredPackage.upsert({
                where: { type: p.type },
                create: { type: p.type, price: p.price, description: p.description || null },
                update: { price: p.price, description: p.description || null },
            }),
        ),
    )
    return NextResponse.json({ packages: await getSponsoredPackages() })
}
