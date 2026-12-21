import { NextRequest, NextResponse, after } from 'next/server'
import { isRateLimited } from '@/lib/auth/form-guard'
import { requestPasswordReset } from '@/lib/auth/password-reset'
import { forgotPasswordSchema } from '@/lib/validators'

// Emails a 6-digit password reset code (/forgot-password, step 1). The answer is the same, and equally fast,
// whether or not the address has an account.
export async function POST(request: NextRequest) {
    const result = forgotPasswordSchema.safeParse(await request.json().catch(() => null))
    if (!result.success) {
        return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 })
    }
    if (isRateLimited(request, 'forgot-password', 5, 15 * 60 * 1000)) {
        return NextResponse.json({ error: 'Too many requests. Please try again in 15 minutes.' }, { status: 429 })
    }

    after(async () => {
        try {
            await requestPasswordReset(result.data.email)
        } catch (error) {
            console.error('Password reset request failed:', error)
        }
    })
    return NextResponse.json({ success: true })
}
