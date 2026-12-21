'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'

type Step = 'email' | 'code' | 'done'

const RESEND_AFTER_SECONDS = 60
const FALLBACK_ERROR = 'Something went wrong. Please try again.'

async function post(url: string, body: object): Promise<void> {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || FALLBACK_ERROR)
}

/** Forgot password: account email -> 6-digit code by email -> new password. */
export function ForgotPasswordForm() {
    const [step, setStep] = useState<Step>('email')
    const [email, setEmail] = useState('')
    const [code, setCode] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [wait, setWait] = useState(0)

    useEffect(() => {
        if (wait <= 0) return
        const timer = setTimeout(() => setWait(wait - 1), 1000)
        return () => clearTimeout(timer)
    }, [wait])

    async function run(action: () => Promise<void>) {
        setError(null)
        setLoading(true)
        try {
            await action()
        } catch (err) {
            setError(err instanceof Error ? err.message : FALLBACK_ERROR)
        } finally {
            setLoading(false)
        }
    }

    const sendCode = () =>
        run(async () => {
            await post('/api/auth/forgot-password', { email })
            setCode('')
            setStep('code')
            setWait(RESEND_AFTER_SECONDS)
        })

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (step === 'email') return sendCode()
        if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from the email')
        if (password.length < 8) return setError('Password must be at least 8 characters')
        if (password !== confirmPassword) return setError('Passwords do not match')
        return run(async () => {
            await post('/api/auth/reset-password', { email, code, password })
            setStep('done')
        })
    }

    const passwordFields = [
        { id: 'password', label: 'New password', value: password, set: setPassword },
        { id: 'confirmPassword', label: 'Confirm new password', value: confirmPassword, set: setConfirmPassword },
    ]

    return (
        <div className="min-h-[calc(100vh-200px)] flex items-center justify-center py-12">
            <Card className="w-full max-w-md">
                <CardHeader className="text-center">
                    <CardTitle className="text-2xl">
                        {step === 'email' ? 'Forgot password' : step === 'code' ? 'Enter your code' : 'Password changed'}
                    </CardTitle>
                    <CardDescription className="break-words">
                        {step === 'email' && 'Enter your account email and we will send you a 6-digit code.'}
                        {step === 'code' && (
                            <>
                                If <span className="font-medium text-foreground">{email}</span> has an account, we just sent it a
                                6-digit code. It expires in 10 minutes. Check your spam folder too.
                            </>
                        )}
                        {step === 'done' && 'You can now log in with your new password. Every device was signed out.'}
                    </CardDescription>
                </CardHeader>
                {step === 'done' ? (
                    <CardFooter>
                        <Button asChild className="w-full">
                            <Link href="/login">Go to login</Link>
                        </Button>
                    </CardFooter>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-4">
                            {error && (
                                <Alert variant="destructive">
                                    <AlertDescription>{error}</AlertDescription>
                                </Alert>
                            )}
                            {step === 'email' ? (
                                <div className="space-y-2">
                                    <Label htmlFor="email">Email</Label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            id="email"
                                            type="email"
                                            autoComplete="email"
                                            placeholder="name@email.com"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className="pl-10"
                                            required
                                            disabled={loading}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="space-y-2">
                                        <Label htmlFor="code">6-digit code</Label>
                                        <Input
                                            id="code"
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            autoFocus
                                            placeholder="000000"
                                            value={code}
                                            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                            className="h-12 text-center font-mono text-xl tracking-[0.5em] md:text-xl"
                                            required
                                            disabled={loading}
                                        />
                                    </div>
                                    {passwordFields.map((field, i) => (
                                        <div key={field.id} className="space-y-2">
                                            <Label htmlFor={field.id}>{field.label}</Label>
                                            <div className="relative">
                                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                                <Input
                                                    id={field.id}
                                                    type={showPassword ? 'text' : 'password'}
                                                    autoComplete="new-password"
                                                    value={field.value}
                                                    onChange={(e) => field.set(e.target.value)}
                                                    className="pl-10 pr-10"
                                                    maxLength={128}
                                                    required
                                                    disabled={loading}
                                                />
                                                {i === 0 && (
                                                    <button
                                                        type="button"
                                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                        onClick={() => setShowPassword(!showPassword)}
                                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                                    >
                                                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </>
                            )}
                        </CardContent>
                        <CardFooter className="flex flex-col gap-3 pt-6">
                            <Button type="submit" className="w-full" disabled={loading}>
                                {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                                {step === 'email' ? 'Send code' : 'Save new password'}
                            </Button>
                            {step === 'code' && (
                                <Button type="button" variant="ghost" className="w-full" disabled={loading || wait > 0} onClick={sendCode}>
                                    {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
                                </Button>
                            )}
                            <Link href="/login" className="text-sm text-primary hover:underline">
                                Back to login
                            </Link>
                        </CardFooter>
                    </form>
                )}
            </Card>
        </div>
    )
}
