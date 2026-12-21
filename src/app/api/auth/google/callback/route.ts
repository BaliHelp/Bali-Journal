import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/db'
import { createSession, setSessionCookie } from '@/lib/auth'
import {
    GOOGLE_STATE_COOKIE,
    GoogleFlowState,
    exchangeGoogleCode,
    googleOwnsEmail,
    googleRedirectUri,
    isGoogleAuthConfigured,
    safeNextPath,
} from '@/lib/auth/google'

function readFlow(raw: string | undefined): GoogleFlowState | null {
    if (!raw) return null
    try {
        const flow = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))
        return typeof flow?.state === 'string' && typeof flow?.verifier === 'string' ? flow : null
    } catch {
        return null
    }
}

function sameString(a: string, b: string): boolean {
    const left = Buffer.from(a)
    const right = Buffer.from(b)
    return left.length === right.length && timingSafeEqual(left, right)
}

/** Step 2 of "Continue with Google": Google sends the visitor back here with a one-time code. */
export async function GET(request: NextRequest) {
    const fail = (code: string) => {
        const response = NextResponse.redirect(new URL(`/login?error=${code}`, request.url))
        response.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: '/api/auth/google' })
        return response
    }

    if (!isGoogleAuthConfigured()) return fail('google_not_configured')

    const params = request.nextUrl.searchParams
    if (params.get('error')) return fail(params.get('error') === 'access_denied' ? 'google_cancelled' : 'google_failed')

    const flow = readFlow(request.cookies.get(GOOGLE_STATE_COOKIE)?.value)
    const code = params.get('code')
    const state = params.get('state')
    if (!flow || !code || !state || !sameString(state, flow.state)) return fail('google_expired')

    try {
        const profile = await exchangeGoogleCode(code, googleRedirectUri(request.url), flow.verifier)
        if (!profile.emailVerified) return fail('google_unverified')

        let user = await db.user.findFirst({ where: { email: { equals: profile.email, mode: 'insensitive' } } })

        if (user) {
            // An existing account is only opened through Google when Google is
            // the authority for that address - see googleOwnsEmail().
            if (!googleOwnsEmail(profile)) return fail('google_use_password')
            if (!user.avatar && profile.picture) {
                user = await db.user.update({ where: { id: user.id }, data: { avatar: profile.picture } })
            }
        } else {
            user = await db.user.create({
                data: {
                    email: profile.email,
                    name: profile.name,
                    avatar: profile.picture,
                    password: null,
                    role: 'USER',
                },
            })
        }

        const token = await createSession(user.id)
        await setSessionCookie(token)

        // Same landing rules as the password login page.
        let destination = safeNextPath(flow.next) || '/'
        if (user.role === 'ADMIN' || user.role === 'EDITOR') {
            destination = '/admin'
        } else if (!flow.next) {
            const advertiser = await db.advertiser.findUnique({ where: { userId: user.id }, select: { id: true } })
            if (advertiser) destination = '/advertiser'
        }

        const response = NextResponse.redirect(new URL(destination, request.url))
        response.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: '/api/auth/google' })
        return response
    } catch (error) {
        console.error('Google sign-in failed:', error)
        return fail('google_failed')
    }
}
