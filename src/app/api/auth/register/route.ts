import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, createSession, setSessionCookie } from '@/lib/auth'
import { registerSchema } from '@/lib/validators'
import { checkFormGuard } from '@/lib/auth/form-guard'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Bot screen (hidden field, fill time, per-IP limit) - see form-guard.ts.
    // 30 fake accounts were registered by the contact-form spam bot.
    const guard = checkFormGuard({
      request,
      form: 'register',
      honeypot: body?.website,
      startedAt: body?.startedAt,
      max: 5,
      windowMs: 60 * 60 * 1000,
    })
    if (!guard.ok) {
      return NextResponse.json(
        { error: guard.reason === 'rate_limited' ? 'Terlalu banyak pendaftaran. Coba lagi nanti.' : 'Silakan coba lagi.' },
        { status: guard.reason === 'rate_limited' ? 429 : 400 }
      )
    }

    // Validate input
    const result = registerSchema.safeParse(body)
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues[0].message },
        { status: 400 }
      )
    }

    const { email, password, name } = result.data

    // Check if user exists
    const existingUser = await db.user.findUnique({
      where: { email },
    })

    if (existingUser) {
      return NextResponse.json(
        { error: 'Email sudah terdaftar' },
        { status: 400 }
      )
    }

    // Hash password
    const hashedPassword = await hashPassword(password)

    // Create user
    const user = await db.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role: 'USER',
      },
    })

    // Create session
    const token = await createSession(user.id)
    await setSessionCookie(token)

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    })
  } catch (error) {
    console.error('Register error:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat registrasi' },
      { status: 500 }
    )
  }
}
