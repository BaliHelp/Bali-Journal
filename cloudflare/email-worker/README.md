# Email Worker: info@ and contact@ into the Admin Email panel

Cloudflare Email Routing hands every message for info@ and contact@ to this
Worker. The Worker forwards it to Gmail first, then copies it to the website,
where it appears in Admin Dashboard -> Email -> Kotak Masuk.

Deploy the website first (it needs `/api/email/inbound` and the
`email_messages` table), then:

1. **Website env (Vercel)**: set `INBOUND_EMAIL_SECRET` to a long random
   string (`openssl rand -hex 32`) and redeploy.
2. **Create the Worker**: Cloudflare dashboard -> Compute -> Workers & Pages ->
   Create -> Worker, name `balijournal-email`, then Edit code, paste
   `worker.js`, Deploy.
3. **Worker variables** (Settings -> Variables and Secrets):
   - `FORWARD_TO` (text): the Gmail address, a verified destination
   - `SITE_INBOUND_URL` (text): `https://www.balijournal.com/api/email/inbound`
   - `INBOUND_EMAIL_SECRET` (secret): the same value as in step 1
4. **Switch the routing rules**: Email Routing -> Routing rules -> edit
   `info@balijournal.com` and `contact@balijournal.com`: action
   "Send to a Worker", Worker `balijournal-email`. Leave Catch-all on Drop.
5. **Test**: send a mail to info@. It should arrive in Gmail AND appear in the
   panel's Kotak Masuk within a few seconds. The Email Routing activity log
   shows it as "Delivered to Worker".

Undo: set both rules back to "Send to an email" -> the Gmail address.

Cost: Workers free plan (100,000 requests/day); one request per email.
