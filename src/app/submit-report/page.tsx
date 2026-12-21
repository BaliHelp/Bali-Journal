'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { HoneypotField, useFormOpenedAt } from '@/components/auth/bot-guard'
import { Loader2, Send, Shield, AlertTriangle, CheckCircle } from 'lucide-react'

const categories = [
  { value: 'LOCAL', label: 'Local' },
  { value: 'GOVERNMENT', label: 'Government' },
  { value: 'INCIDENTS', label: 'Incidents' },
  { value: 'TOURISM', label: 'Tourism' },
  { value: 'INVESTMENT', label: 'Investment' },
  { value: 'JOBS', label: 'Jobs' },
  { value: 'OPINION', label: 'Opinion' },
]

const sourceTypes = [
  { value: 'WITNESS', label: 'I saw it myself' },
  { value: 'DOCUMENTS', label: 'I have documents, photos or video' },
  { value: 'INSIDER', label: 'I work inside the organisation involved' },
  { value: 'HEARD', label: 'I heard it from other people' },
  { value: 'OTHER', label: 'Other' },
]

/** One link per line; a missing scheme gets https:// so "drive.google.com/..." still counts. */
function parseLinks(raw: string): { links: string[]; invalid: string | null } {
  const links: string[] = []
  for (const line of raw.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const candidate = /^https?:\/\//i.test(line) ? line : `https://${line}`
    try {
      const url = new URL(candidate)
      if (!url.hostname.includes('.')) return { links, invalid: line }
      links.push(url.toString())
    } catch {
      return { links, invalid: line }
    }
  }
  return { links, invalid: null }
}

export default function SubmitReportPage() {
  const router = useRouter()
  const openedAt = useFormOpenedAt()
  const honeypotRef = useRef<HTMLInputElement>(null)
  const [formData, setFormData] = useState({
    title: '',
    category: '',
    content: '',
    explanation: '',
    location: '',
    incidentDate: '',
    sourceType: '',
    wantsAnonymity: false,
    sourceContact: '',
    evidenceLinks: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function set<K extends keyof typeof formData>(key: K, value: (typeof formData)[K]) {
    setFormData((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!formData.category) {
      setError('Please choose a category.')
      return
    }
    const { links, invalid } = parseLinks(formData.evidenceLinks)
    if (invalid) {
      setError(`This evidence link does not look like a web address: ${invalid}`)
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title,
          category: formData.category,
          content: formData.content,
          explanation: formData.explanation,
          location: formData.location,
          incidentDate: formData.incidentDate,
          sourceType: formData.sourceType || undefined,
          wantsAnonymity: formData.wantsAnonymity,
          sourceContact: formData.sourceContact,
          evidenceLinks: links,
          website: honeypotRef.current?.value || '',
          startedAt: openedAt.current,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Failed to submit report')
      }
      setSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="min-h-[calc(100vh-200px)] flex items-center justify-center py-12">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-6">
            <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Report Submitted</h2>
            <p className="text-muted-foreground mb-6">
              Thank you. Our editors will review your report and verify it before anything is published.
              {formData.sourceContact.includes('@') ? ' A confirmation has been sent to your email.' : ''}
            </p>
            <Button onClick={() => router.push('/')}>Back to Home</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="py-12">
      <div className="container mx-auto max-w-3xl px-4">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Submit Report</h1>
          <p className="text-muted-foreground">
            Send a news tip or information to the Bali Journal editorial team
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <div className="flex items-start gap-3 p-4 rounded-lg border bg-muted/30">
            <Shield className="h-5 w-5 text-primary mt-0.5" />
            <div>
              <h3 className="font-medium text-sm">Identity Protected</h3>
              <p className="text-xs text-muted-foreground">
                Your identity is kept confidential. Tick &quot;keep me anonymous&quot; and we will never publish your name.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-lg border bg-muted/30">
            <AlertTriangle className="h-5 w-5 text-primary mt-0.5" />
            <div>
              <h3 className="font-medium text-sm">Verified Before Publishing</h3>
              <p className="text-xs text-muted-foreground">
                Every tip is checked by our editors. Documents, photos and links help us verify faster.
              </p>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Report Form</CardTitle>
            <CardDescription>Fields marked * are required</CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-5">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <HoneypotField ref={honeypotRef} />

              <div className="space-y-2">
                <Label htmlFor="title">Report Title *</Label>
                <Input
                  id="title"
                  placeholder="Brief title of your report"
                  value={formData.title}
                  onChange={(e) => set('title', e.target.value)}
                  required
                  minLength={5}
                  maxLength={200}
                  disabled={loading}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="category">Category *</Label>
                  <Select value={formData.category} onValueChange={(v) => set('category', v)} disabled={loading}>
                    <SelectTrigger id="category">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          {cat.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sourceType">How do you know this?</Label>
                  <Select value={formData.sourceType} onValueChange={(v) => set('sourceType', v)} disabled={loading}>
                    <SelectTrigger id="sourceType">
                      <SelectValue placeholder="Select one" />
                    </SelectTrigger>
                    <SelectContent>
                      {sourceTypes.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="location">Location</Label>
                  <Input
                    id="location"
                    placeholder="e.g. Canggu, Badung"
                    value={formData.location}
                    onChange={(e) => set('location', e.target.value)}
                    maxLength={200}
                    disabled={loading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="incidentDate">When did it happen?</Label>
                  <Input
                    id="incidentDate"
                    placeholder="e.g. 18 Dec 2026, around 9 pm"
                    value={formData.incidentDate}
                    onChange={(e) => set('incidentDate', e.target.value)}
                    maxLength={100}
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="content">What happened? *</Label>
                <Textarea
                  id="content"
                  placeholder="Describe the facts: who, what, when, where..."
                  rows={6}
                  value={formData.content}
                  onChange={(e) => set('content', e.target.value)}
                  required
                  minLength={20}
                  maxLength={10000}
                  disabled={loading}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="explanation">Explanation / Additional Context</Label>
                <Textarea
                  id="explanation"
                  placeholder="Why does this matter? Background, who is affected, what you think should be checked, anything our journalists should know..."
                  rows={5}
                  value={formData.explanation}
                  onChange={(e) => set('explanation', e.target.value)}
                  maxLength={10000}
                  disabled={loading}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="evidenceLinks">Supporting Evidence Links</Label>
                <Textarea
                  id="evidenceLinks"
                  placeholder="Links to documents, photos, or videos (one per line)"
                  rows={3}
                  value={formData.evidenceLinks}
                  onChange={(e) => set('evidenceLinks', e.target.value)}
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">Google Drive, Dropbox, or other file sharing services</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="sourceContact">Contact (Optional)</Label>
                <Input
                  id="sourceContact"
                  placeholder="Email or phone number so our editors can follow up"
                  value={formData.sourceContact}
                  onChange={(e) => set('sourceContact', e.target.value)}
                  maxLength={200}
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Only our editors see this. If you enter an email, you will get a confirmation.
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-lg border p-3">
                <Checkbox
                  id="wantsAnonymity"
                  checked={formData.wantsAnonymity}
                  onCheckedChange={(v) => set('wantsAnonymity', v === true)}
                  disabled={loading}
                  className="mt-0.5"
                />
                <Label htmlFor="wantsAnonymity" className="font-normal leading-snug cursor-pointer">
                  Keep me anonymous. Do not publish my name or any detail that could identify me.
                </Label>
              </div>

              <div className="pt-2">
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Submit Report
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </form>
        </Card>
      </div>
    </div>
  )
}
