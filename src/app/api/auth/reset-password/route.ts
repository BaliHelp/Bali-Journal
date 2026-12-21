import { NextRequest, NextResponse, after } from 'next/server'
import { clientIp, isRateLimited } from '@/lib/auth/form-guard'
import { resetPassword, sendPasswordChangedEmail } from '@/lib/auth/password-reset'
import { clearAttempts } from '@/lib/auth/rate-limit'
import { resetPasswordSchema } from '@/lib/validators'

// Sets a new password with the emailed 6-digit code (/forgot-password, step 2).
export async function POST(request: NextRequest) {
    if (isRateLimited(request, 'reset-password', 15, 15 * 60 * 1000)) {
        return NextResponse.json({ error: 'Too many attempts. Please try again in 15 minutes.' }, { status: 429 })
    }

    const result = resetPasswordSchema.safeParse(await request.json().catch(() => null))
    if (!result.success) {
        const issue = result.error.issues[0]
        return NextResponse.json({ error: issue.path.length ? issue.message : 'Invalid request' }, { status: 400 })
    }

    try {
        const { email, code, password } = result.data
        const user = await resetPassword(email, code, password)
        if (!user) {
            return NextResponse.json({ error: 'That code is wrong or has expired. Check the newest email, or request a new code.' }, { status: 400 })
        }
        // Someone who forgot their password has often just been locked out of the login form too.
        clearAttempts(`${clientIp(request)}:${user.email}`)
        after(() => sendPasswordChangedEmail(user))
        return NextResponse.json({ success: true })
    } catch (error) {
        console.error('Password reset failed:', error)
        return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
}
