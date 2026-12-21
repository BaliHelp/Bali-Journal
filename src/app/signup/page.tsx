import { redirect } from 'next/navigation'

// The sign-up page lives at /register; /signup is the name people (and links
// from other sites) often try first.
export default function SignupPage() {
    redirect('/register')
}
