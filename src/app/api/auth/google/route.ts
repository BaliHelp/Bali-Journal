import { NextRequest, NextResponse } from 'next/server'
import {
    GOOGLE_STATE_COOKIE,
    GOOGLE_STATE_MAX_AGE,
    buildGoogleAuthUrl,
    createGoogleFlow,
    googleRedirectUri,
    isGoogleAuthConfigured,
} from '@/lib/auth/google'

/** Step 1 of "Continue with Google": send the visitor to Google's consent screen. */
export async function GET(request: NextRequest) {
    if (!isGoogleAuthConfigured()) {
        return NextResponse.redirect(new URL('/login?error=google_not_configured', request.url))
    }

    const { flow, challenge } = createGoogleFlow(request.nextUrl.searchParams.get('next') || '')
    const response = NextResponse.redirect(buildGoogleAuthUrl(googleRedirectUri(request.url), flow, challenge))
    response.cookies.set(GOOGLE_STATE_COOKIE, Buffer.from(JSON.stringify(flow)).toString('base64url'), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: GOOGLE_STATE_MAX_AGE,
        path: '/api/auth/google',
    })
    return response
}
