import { Metadata } from 'next'
import Link from 'next/link'
import { COMPANY_NAME, PRIVACY_POLICY_LAST_UPDATED } from '@/lib/site-config'

export const metadata: Metadata = {
    title: 'Privacy Policy - Bali Journal',
    description: 'How Bali Journal collects, uses, stores and protects personal data, including data received through Sign in with Google.',
    alternates: {
        canonical: '/privacy-policy',
    },
}

const CONTACT_EMAIL = 'info@balijournal.com'

export default function PrivacyPolicyPage() {
    return (
        <div className="container mx-auto px-4 py-12 max-w-4xl">
            <h1 className="text-3xl font-bold mb-6">Privacy Policy</h1>
            <p className="text-muted-foreground mb-8">Last Updated: {PRIVACY_POLICY_LAST_UPDATED}</p>

            <div className="prose prose-slate dark:prose-invert max-w-none space-y-6">
                <section>
                    <h2 className="text-xl font-semibold mb-2">1. Who we are</h2>
                    <p>
                        Bali Journal (www.balijournal.com) is an independent news website covering tourism, government,
                        investment, incidents and local life in Bali, Indonesia. It is published by {COMPANY_NAME}, which
                        is responsible for the personal data described in this policy.
                    </p>
                    <p>
                        This policy explains what personal data we collect, why we collect it, who we share it with, how
                        long we keep it, and how you can ask us to delete it. Questions can be sent to{' '}
                        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">2. Reading without an account</h2>
                    <p>
                        Every article on Bali Journal can be read without an account and without signing in. You only
                        need an account to post comments or to manage advertising. Subscribing to our newsletter, sending
                        us a message or submitting a news tip does not require an account.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">3. Information we collect</h2>
                    <ul>
                        <li>
                            <strong>Account information.</strong> When you register with an email address, we store your
                            name, your email address and your password. Passwords are stored only as a one-way hash, never
                            in readable form. You may add a profile picture and a short bio.
                        </li>
                        <li>
                            <strong>Sign in with Google.</strong> If you choose &quot;Continue with Google&quot;, we receive
                            the information described in section 4.
                        </li>
                        <li>
                            <strong>Comments.</strong> The text of your comment, the article it belongs to and the time it
                            was posted. Comments are checked by automated moderation tools, which record a toxicity score
                            and a legal-risk score for each comment.
                        </li>
                        <li>
                            <strong>Newsletter.</strong> Your email address, and your name if you give it.
                        </li>
                        <li>
                            <strong>Messages to us.</strong> When you use the contact form or email one of our addresses,
                            we store your name, email address, the subject and the message, including the content of
                            emails sent to our addresses and how many attachments they had.
                        </li>
                        <li>
                            <strong>News tips and reports.</strong> The title, category and content of your report, your
                            explanation, the location and time you give, how you know about it, whether you asked to stay
                            anonymous, any evidence links, and any contact details you choose to include. If you ask to stay
                            anonymous, we never publish your name or details that could identify you.
                        </li>
                        <li>
                            <strong>Advertisers.</strong> Advertiser type, company name, phone number, the ads you submit,
                            the briefs and references you send for sponsored content (advertorials, press releases and
                            sponsored pages), invoices, the payment proof you upload, and the payment status and method.
                            When you pay online, card numbers and bank or e-wallet details are entered on DOKU&apos;s payment
                            page and are not received or stored by us.
                        </li>
                        <li>
                            <strong>Technical data.</strong> Our hosting provider processes your IP address and browser
                            details to deliver pages and protect the site. We also use your IP address briefly, in memory
                            only, to limit how often forms can be sent. We record search terms typed into our search box
                            without linking them to you.
                        </li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">4. Google user data</h2>
                    <p>
                        &quot;Continue with Google&quot; on our{' '}
                        <Link href="/login">login</Link> and <Link href="/register">registration</Link> pages lets you
                        create and use a Bali Journal account without a separate password. This section explains how
                        Bali Journal accesses, uses, stores, protects, shares, retains and deletes Google user data.
                    </p>

                    <h3 className="text-lg font-semibold mt-4 mb-2">4.1 Google user data we access</h3>
                    <p>
                        We request only Google&apos;s basic &quot;openid&quot;, &quot;email&quot; and &quot;profile&quot;
                        scopes. Our application accesses:
                    </p>
                    <ul>
                        <li>your email address, and whether Google has verified it;</li>
                        <li>your name;</li>
                        <li>the web address of your Google profile picture.</li>
                    </ul>
                    <p>
                        If your address belongs to a Google Workspace organisation, Google also tells us its domain. We
                        use it once during sign-in to check that Google manages the address, and we do not store it. We
                        never receive your Google password, and we cannot access your Gmail, Google Drive, contacts,
                        calendar or any other Google data.
                    </p>

                    <h3 className="text-lg font-semibold mt-4 mb-2">4.2 How we use Google user data</h3>
                    <p>We use Google user data only to provide the sign-in and account features you ask for:</p>
                    <ul>
                        <li>to create your account, or sign you in to the account that already uses that email address;</li>
                        <li>to show your name and profile picture on your account and next to comments you choose to post.</li>
                    </ul>
                    <p>
                        We do not use Google user data for advertising, we do not sell it, and we do not use it for any
                        purpose other than providing and improving these features. We do not use Google user data to
                        develop, improve or train generalized or non-personalized artificial intelligence or
                        machine-learning models.
                    </p>

                    <h3 className="text-lg font-semibold mt-4 mb-2">4.3 How we store and protect Google user data</h3>
                    <p>
                        Your name, email address and profile picture address are stored in our account database, hosted
                        by Supabase, which encrypts stored data. All data travels over encrypted HTTPS connections. The
                        sign-in step is protected against forgery with a one-time state value and PKCE. We do not store
                        Google access tokens or refresh tokens: the token used to sign you in is discarded once sign-in
                        is complete. Only our editors and administrators can view account data, using their own
                        accounts, and our database blocks direct public access.
                    </p>

                    <h3 className="text-lg font-semibold mt-4 mb-2">4.4 Who we share Google user data with</h3>
                    <p>
                        We do not sell, rent, transfer or disclose Google user data to third parties, except:
                    </p>
                    <ul>
                        <li>
                            to the providers that host our website and database (Vercel and Supabase), which process it
                            only on our behalf to run Bali Journal;
                        </li>
                        <li>when Indonesian law, a court order or a competent authority requires it.</li>
                    </ul>
                    <p>
                        Your name and profile picture are shown publicly only next to comments you choose to post. We do
                        not share Google user data with advertisers, data brokers or artificial intelligence services.
                    </p>

                    <h3 className="text-lg font-semibold mt-4 mb-2">4.5 How long we keep Google user data, and how to delete it</h3>
                    <p>
                        We keep Google user data only while your account exists. To delete it, email{' '}
                        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address linked to your account.
                        Within 30 days we delete your name, email address, profile picture and sign-in sessions from our
                        systems. You can also remove Bali Journal&apos;s access to your Google account at any time at{' '}
                        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">
                            myaccount.google.com/permissions
                        </a>
                        ; this stops future sign-ins with Google.
                    </p>

                    <h3 className="text-lg font-semibold mt-4 mb-2">4.6 Limited Use</h3>
                    <p>
                        Bali Journal&apos;s use and transfer of information received from Google APIs will adhere to the{' '}
                        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
                            Google API Services User Data Policy
                        </a>
                        , including the Limited Use requirements.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">5. How we use your information</h2>
                    <ul>
                        <li>to create, secure and sign you in to your account;</li>
                        <li>to publish and moderate comments;</li>
                        <li>to send the newsletter you subscribed to;</li>
                        <li>to reply to your messages and follow up on news tips;</li>
                        <li>to run advertising bookings and invoices for advertisers;</li>
                        <li>to protect the site against spam, fraud and abuse;</li>
                        <li>to meet our legal obligations.</li>
                    </ul>
                    <p>
                        We do not sell personal data, and we do not use it for third-party advertising or profiling.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">6. Cookies and local storage</h2>
                    <p>We use only the cookies needed to run the site:</p>
                    <ul>
                        <li>
                            <code>session_token</code>: keeps you signed in. It is set only after you sign in and expires
                            after 7 days.
                        </li>
                        <li>
                            <code>google_oauth</code>: protects the Google sign-in step against forgery. It exists only
                            during sign-in and expires after 10 minutes.
                        </li>
                    </ul>
                    <p>
                        We also save your language choice (English or Indonesian) in your browser&apos;s local storage. We
                        do not use advertising or third-party tracking cookies. You can block or delete cookies in your
                        browser settings, but you will then not be able to stay signed in.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">7. Service providers</h2>
                    <p>
                        We use these providers to run the site. They process personal data only on our behalf and for the
                        purposes in this policy:
                    </p>
                    <ul>
                        <li><strong>Vercel</strong>: website hosting;</li>
                        <li><strong>Supabase</strong>: database and file storage;</li>
                        <li><strong>Resend</strong>: sending email, including newsletters and our replies;</li>
                        <li><strong>Cloudflare</strong>: receiving email sent to our addresses;</li>
                        <li><strong>Google</strong>: Sign in with Google;</li>
                        <li><strong>DOKU</strong>: online payment of advertising invoices, which receives the advertiser&apos;s name, email address, phone number, the invoice number and the amount;</li>
                        <li><strong>AI service providers</strong>: automated comment moderation, which receives the text of comments only.</li>
                    </ul>
                    <p>
                        Some of these providers may store or process data outside Indonesia. We may also disclose data when Indonesian
                        law, a court order or a competent authority requires it.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">8. How long we keep data</h2>
                    <ul>
                        <li>Account data, including data received from Google: until you delete your account or ask us to.</li>
                        <li>Sign-in sessions: 7 days.</li>
                        <li>Newsletter subscriptions: until you unsubscribe.</li>
                        <li>Messages, news tips and advertiser records: as long as needed to handle them and to meet legal and accounting obligations.</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">9. Your rights and deleting your data</h2>
                    <p>
                        You can ask to see, correct or delete your personal data, or withdraw your consent, by emailing{' '}
                        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address linked to your account.
                        When we delete an account, we remove your name, email address, profile picture and sign-in sessions,
                        including all data received from Google. We complete requests within 30 days. These rights include
                        those under Indonesia&apos;s Personal Data Protection Law (Law No. 27 of 2022).
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">10. Security</h2>
                    <p>
                        All traffic to the site is encrypted with HTTPS. Passwords are hashed. Access to personal data is
                        limited to our editors and administrators, and our database blocks direct public access.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">11. Children</h2>
                    <p>
                        Bali Journal is not intended for children under 13, and we do not knowingly collect their
                        personal data. If you believe a child has given us personal data, contact us and we will delete it.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">12. Changes to this policy</h2>
                    <p>
                        When we change this policy, we update the date at the top of this page. If a change affects how we
                        use data received from Google, we will ask for your consent again where required.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-2">13. Contact us</h2>
                    <p>
                        Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, or use our{' '}
                        <Link href="/contact">contact form</Link>. See also our{' '}
                        <Link href="/terms-conditions">Terms &amp; Conditions</Link>.
                    </p>
                </section>
            </div>
        </div>
    )
}
