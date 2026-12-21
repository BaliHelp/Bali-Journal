import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth/session'
import { notifyCustomer, siteLink } from '@/lib/notify'

// "Forgot password" for the site's own login (users table + bcrypt - NOT
// Supabase Auth, so Supabase's built-in OTP email does not apply here).
// /forgot-password: email -> 6-digit code by email -> code + new password.
// Six digits can be guessed, so tries are counted in the DB: 5 per code and
// 3 codes per account per hour, whatever IP or server instance they come from.

const CODE_TTL_MS = 10 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const MAX_CODES_PER_HOUR = 3
const MAX_ATTEMPTS = 5

function hashCode(userId: string, code: string): string {
    return createHash('sha256').update(`${userId}:${code}`).digest('hex')
}

async function findAccount(email: string) {
    // Insensitive "equals" is a LIKE in Postgres ("_" matches any character),
    // so the match is confirmed here.
    const candidates = await db.user.findMany({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true, email: true, name: true },
    })
    return candidates.find((u) => u.email.toLowerCase() === email) || null
}

/** Emails a code if the address has an account. Says nothing either way: the caller answers the same for both. */
export async function requestPasswordReset(email: string): Promise<void> {
    const user = await findAccount(email)
    if (!user) return

    const now = Date.now()
    await db.passwordResetCode.deleteMany({ where: { userId: user.id, createdAt: { lt: new Date(now - HOUR_MS) } } })
    if ((await db.passwordResetCode.count({ where: { userId: user.id } })) >= MAX_CODES_PER_HOUR) return

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    await db.passwordResetCode.create({
        data: { userId: user.id, codeHash: hashCode(user.id, code), expiresAt: new Date(now + CODE_TTL_MS) },
    })

    await notifyCustomer({
        to: user.email,
        subject: `${code} is your Bali Journal password reset code`,
        paragraphs: [
            `Hi${user.name ? ` ${user.name}` : ''},`,
            'Enter this code on the Bali Journal website to set a new password. It expires in 10 minutes.',
        ],
        code,
        footnote: 'Never share this code. Our team will not ask for it. If you did not request it, ignore this email: your password stays the same.',
    })
}

/**
 * Sets the new password and signs the account out everywhere. Returns the
 * account, or null when the code is wrong, expired, used up or replaced by a newer one.
 */
export async function resetPassword(email: string, code: string, password: string): Promise<{ email: string; name: string | null } | null> {
    const user = await findAccount(email)
    if (!user) return null
    const row = await db.passwordResetCode.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } })
    if (!row || row.expiresAt < new Date()) return null

    // Count the try before looking at the code, so parallel guesses cannot get past the limit.
    const counted = await db.passwordResetCode.updateMany({
        where: { id: row.id, attempts: { lt: MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
    })
    if (counted.count !== 1) return null
    if (!timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hashCode(user.id, code)))) return null

    const hashed = await hashPassword(password)
    const done = await db.$transaction(async (tx) => {
        // Deleting the row is what claims it: of two requests with the same code, one deletes it.
        const claimed = await tx.passwordResetCode.deleteMany({ where: { id: row.id } })
        if (claimed.count !== 1) return false
        await tx.user.update({ where: { id: user.id }, data: { password: hashed } })
        await tx.passwordResetCode.deleteMany({ where: { userId: user.id } })
        await tx.session.deleteMany({ where: { userId: user.id } })
        return true
    })
    return done ? { email: user.email, name: user.name } : null
}

/** Tells the owner, in case it was not them. Never throws. */
export async function sendPasswordChangedEmail(user: { email: string; name: string | null }): Promise<void> {
    await notifyCustomer({
        to: user.email,
        subject: 'Your Bali Journal password was changed',
        paragraphs: [
            `Hi${user.name ? ` ${user.name}` : ''},`,
            'The password for your Bali Journal account was just changed, and every device was signed out.',
            'If this was not you, reset your password again now and reply to this email.',
        ],
        link: { label: 'Reset password', href: siteLink('/forgot-password') },
    })
}
