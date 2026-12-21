import { NextResponse } from 'next/server'
import { getSponsoredPackages } from '@/lib/sponsored/packages'

export async function GET() {
    try {
        return NextResponse.json({ packages: await getSponsoredPackages() })
    } catch (error) {
        console.error('Sponsored packages error:', error)
        return NextResponse.json({ error: 'Failed to load packages' }, { status: 500 })
    }
}
