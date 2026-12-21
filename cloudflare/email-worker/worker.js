// Cloudflare Email Worker for balijournal.com (info@ and contact@).
//
// For every incoming message:
//   1. Forward it to Gmail (FORWARD_TO) - first, so mail is never lost even
//      if the website is down.
//   2. Copy it to the website's Admin Email panel: POST the raw message to
//      SITE_INBOUND_URL with the shared secret (INBOUND_EMAIL_SECRET).
//
// No npm packages: paste this file into the Cloudflare dashboard editor as-is.
// The website parses the message (see src/app/api/email/inbound/route.ts).
//
// Variables (Worker -> Settings -> Variables and Secrets):
//   FORWARD_TO           plain text, the Gmail address to forward to (must be a
//                        verified destination address in Email Routing)
//   SITE_INBOUND_URL     plain text, https://www.balijournal.com/api/email/inbound
//   INBOUND_EMAIL_SECRET secret, the same value as the website's env var

// Vercel refuses request bodies over 4.5 MB; above this only the headers are
// sent and the panel shows a note that the full mail is in Gmail.
const MAX_RAW_BYTES = 4 * 1024 * 1024

export default {
  async email(message, env) {
    let forwarded = false
    try {
      await message.forward(env.FORWARD_TO)
      forwarded = true
    } catch (error) {
      console.log(`forward to ${env.FORWARD_TO} failed: ${error}`)
    }

    const copied = await copyToPanel(message, env)

    // Only reject (bounce) when the mail reached neither Gmail nor the panel.
    if (!forwarded && !copied) {
      message.setReject('Mailbox temporarily unavailable, please try again later')
    }
  },
}

async function copyToPanel(message, env) {
  if (!env.SITE_INBOUND_URL || !env.INBOUND_EMAIL_SECRET) return false
  try {
    let raw = await new Response(message.raw).arrayBuffer()
    let truncated = false
    if (raw.byteLength > MAX_RAW_BYTES) {
      raw = headersOnly(raw)
      truncated = true
    }

    const response = await fetch(env.SITE_INBOUND_URL, {
      method: 'POST',
      headers: {
        'content-type': 'message/rfc822',
        'x-inbound-secret': env.INBOUND_EMAIL_SECRET,
        'x-envelope-from': message.from,
        'x-envelope-to': message.to,
        'x-truncated': truncated ? '1' : '0',
      },
      body: raw,
    })
    if (!response.ok) {
      console.log(`panel copy failed: HTTP ${response.status}`)
      return false
    }
    return true
  } catch (error) {
    console.log(`panel copy error: ${error}`)
    return false
  }
}

// The header block ends at the first empty line (CRLF CRLF, or LF LF).
function headersOnly(raw) {
  const bytes = new Uint8Array(raw)
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) return raw.slice(0, i + 4)
    if (bytes[i] === 10 && bytes[i + 1] === 10) return raw.slice(0, i + 2)
  }
  return raw.slice(0, 64 * 1024)
}
