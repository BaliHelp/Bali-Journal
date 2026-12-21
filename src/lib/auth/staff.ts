import { getSession, type SessionUser } from '@/lib/auth/session'

/** The logged-in ADMIN or EDITOR, or null - the Admin Dashboard's access rule. */
export async function getStaffSession(): Promise<SessionUser | null> {
    const session = await getSession()
    return session && (session.role === 'ADMIN' || session.role === 'EDITOR') ? session : null
}
