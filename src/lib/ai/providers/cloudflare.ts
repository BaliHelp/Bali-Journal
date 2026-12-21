// Cloudflare Workers AI - FLUX.1 [schnell] text-to-image. Added 2026-12-21 as
// extra FREE generator capacity, so Gemini (billing-capped) and Pollinations
// (anonymous limit: 1 image per 45s per network) don't carry every image.
//
// Free tier: 10,000 neurons/day on a free Cloudflare account, no card needed,
// resets 00:00 UTC (https://developers.cloudflare.com/workers-ai/platform/pricing/).
// FLUX schnell is priced at 4.80 neurons per 512x512 tile + 9.60 per step, so a
// 4-step image is roughly 40-80 neurons: on the order of 100+ images a day.
//
// Setup: dash.cloudflare.com -> Workers AI -> "Use REST API" -> create a token
// with the "Workers AI" permission, and copy the Account ID. Put both in .env
// (and Vercel env) as CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. With
// either missing this returns null at once, so the caller's fallback chain
// just moves on, the same as every other optional source.

const MODEL = '@cf/black-forest-labs/flux-1-schnell'

export function isCloudflareImageConfigured(): boolean {
    return !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN)
}

function detectImageType(buffer: Buffer): string | null {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png'
    if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
        return 'image/webp'
    return null
}

export async function generateCloudflareImage(
    prompt: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
    const token = process.env.CLOUDFLARE_API_TOKEN
    if (!accountId || !token) return null

    try {
        const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            // Only `prompt` and `steps`: the API rejects `seed` with 400 "Additional
            // or unevaluated properties '/seed'" (confirmed live 2026-12-21), even
            // though Cloudflare's own docs example sends one.
            body: JSON.stringify({
                prompt: prompt.slice(0, 2048),
                steps: 4, // model default; max is 8
            }),
            signal: AbortSignal.timeout(60_000),
        })
        if (!res.ok) {
            console.error(`Cloudflare Workers AI image generation failed (status ${res.status}):`, (await res.text()).slice(0, 300))
            return null
        }

        // The REST API wraps model output in { result, success, errors }; the
        // model's own schema is { image: <base64 JPEG> }. Accept either shape.
        const data = await res.json()
        const base64: string | undefined = data?.result?.image ?? data?.image
        if (!base64) return null

        const buffer = Buffer.from(base64, 'base64')
        const contentType = detectImageType(buffer)
        if (!contentType) return null
        return { buffer, contentType }
    } catch (error) {
        console.error('Cloudflare Workers AI image generation threw:', error)
        return null
    }
}
