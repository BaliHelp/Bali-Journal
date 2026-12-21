import { createHash, randomBytes } from 'node:crypto'
import { SITE_URL } from '@/lib/site-config'

// "Continue with Google" for the site's own login (custom DB sessions in
// ./session.ts - NOT Supabase Auth). Plain OAuth 2.0 authorization-code flow
// with PKCE + state, run entirely on this server:
//   /api/auth/google           -> redirects to Google's consent screen
//   /api/auth/google/callback  -> exchanges the code, then logs the user in
// Env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (Google Cloud Console ->
// Google Auth Platform -> Clients, type "Web application"). That client must
// list this exact redirect URI: https://www.balijournal.com/api/auth/google/callback

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
export const GOOGLE_STATE_COOKIE = 'google_oauth'
export const GOOGLE_STATE_MAX_AGE = 10 * 60 // seconds

export function isGoogleAuthConfigured(): boolean {
    return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

/**
 * The redirect URI must match the one registered at Google byte for byte.
 * Production always uses SITE_URL (the apex domain 308-redirects to www, so
 * every real visitor is on www); local dev uses the request's own origin so
 * http://localhost:3000 works too once it is added to the Google client.
 */
export function googleRedirectUri(requestUrl: string): string {
    const origin = process.env.NODE_ENV === 'production' ? SITE_URL : new URL(requestUrl).origin
    return `${origin}/api/auth/google/callback`
}

function base64url(buffer: Buffer): string {
    return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export interface GoogleFlowState {
    state: string
    verifier: string
    /** Same-site path to land on after login, e.g. "/advertiser". */
    next: string
}

/** Only same-site relative paths - never an open redirect to another host. */
export function safeNextPath(value: string | null | undefined): string {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return ''
    return value.slice(0, 200)
}

export function createGoogleFlow(next: string): { flow: GoogleFlowState; challenge: string } {
    const verifier = base64url(randomBytes(32))
    const challenge = base64url(createHash('sha256').update(verifier).digest())
    return { flow: { state: base64url(randomBytes(24)), verifier, next: safeNextPath(next) }, challenge }
}

export function buildGoogleAuthUrl(redirectUri: string, flow: GoogleFlowState, challenge: string): string {
    const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state: flow.state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
    })
    return `${AUTH_URL}?${params.toString()}`
}

export interface GoogleProfile {
    sub: string
    email: string
    emailVerified: boolean
    name: string | null
    picture: string | null
    /** Google Workspace domain, only present for Workspace accounts. */
    hostedDomain: string | null
}

/**
 * Exchanges the authorization code and reads the ID token's claims. The ID
 * token comes straight from Google's token endpoint over TLS, which Google
 * documents as sufficient without a signature check; the issuer, audience
 * and expiry are still checked.
 */
export async function exchangeGoogleCode(code: string, redirectUri: string, verifier: string): Promise<GoogleProfile> {
    const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            code,
            client_id: process.env.GOOGLE_CLIENT_ID || '',
            client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            code_verifier: verifier,
        }),
        signal: AbortSignal.timeout(15_000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.id_token) {
        throw new Error(`Google token exchange failed (${res.status}): ${data?.error || 'no id_token'}`)
    }

    const payloadPart = String(data.id_token).split('.')[1]
    if (!payloadPart) throw new Error('Malformed Google ID token')
    const claims = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'))

    if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') {
        throw new Error('Google ID token has an unexpected issuer')
    }
    if (claims.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error('Google ID token was issued for another client')
    if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) throw new Error('Google ID token expired')
    if (!claims.email || !claims.sub) throw new Error('Google ID token has no email')

    return {
        sub: String(claims.sub),
        email: String(claims.email).toLowerCase(),
        emailVerified: claims.email_verified === true || claims.email_verified === 'true',
        name: claims.name ? String(claims.name) : null,
        picture: claims.picture ? String(claims.picture) : null,
        hostedDomain: claims.hd ? String(claims.hd).toLowerCase() : null,
    }
}

/**
 * Whether Google is authoritative for this address, i.e. safe to log into an
 * EXISTING account with it. True for Gmail, and for Google Workspace accounts
 * whose `hd` claim matches the address's domain. A Google account created on
 * some other company's address is not enough on its own: that person may no
 * longer control that mailbox, so it can create a new account but never take
 * over an existing one (which could be an EDITOR or ADMIN).
 */
export function googleOwnsEmail(profile: GoogleProfile): boolean {
    const domain = profile.email.split('@')[1] || ''
    if (domain === 'gmail.com' || domain === 'googlemail.com') return true
    return profile.hostedDomain === domain
}
