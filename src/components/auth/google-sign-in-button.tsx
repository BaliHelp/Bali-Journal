'use client'

import { useEffect, useState } from 'react'

// "Continue with Google" - a plain link, not a fetch: /api/auth/google answers
// with a redirect to Google's consent screen, which must be a full-page
// navigation. See src/lib/auth/google.ts for the whole flow.

const GOOGLE_ERRORS: Record<string, string> = {
    google_not_configured: 'Login dengan Google belum diaktifkan. Hubungi admin.',
    google_cancelled: 'Login dengan Google dibatalkan.',
    google_expired: 'Sesi login Google kedaluwarsa. Silakan coba lagi.',
    google_unverified: 'Email akun Google Anda belum terverifikasi oleh Google.',
    google_use_password: 'Email ini sudah terdaftar. Silakan login dengan email dan password.',
    google_failed: 'Login dengan Google gagal. Silakan coba lagi.',
}

/** Reads ?error=google_* from the URL (set by the callback route) - without useSearchParams, so the page needs no Suspense boundary. */
export function useGoogleAuthError(): string | null {
    const [message, setMessage] = useState<string | null>(null)
    useEffect(() => {
        const code = new URLSearchParams(window.location.search).get('error')
        if (code && GOOGLE_ERRORS[code]) setMessage(GOOGLE_ERRORS[code])
    }, [])
    return message
}

function GoogleLogo() {
    return (
        <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
    )
}

export function GoogleSignInButton({ label = 'Continue with Google' }: { label?: string }) {
    return (
        <a
            href="/api/auth/google"
            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground"
        >
            <GoogleLogo />
            {label}
        </a>
    )
}

export function AuthDivider({ text = 'or' }: { text?: string }) {
    return (
        <div className="relative my-1 w-full">
            <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">{text}</span>
            </div>
        </div>
    )
}
