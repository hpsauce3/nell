# Email (sign-in links and codes)

Nell's sign-in emails (magic link + 6-digit code) are sent by **Supabase Auth** through **Brevo** over SMTP.
Decided 1 Dec 2026 (see `docs/HANDOFF.md` §13). Brevo is a French company with EU data centres, so it fits
CLAUDE.md non-negotiable 8 (UK/EU vendors only).

Why not Supabase's built-in sender: it is for development only, sends roughly 2 emails an hour per project,
and only to members of the Supabase organisation.

The apps never talk to Brevo. Only Supabase holds the SMTP key.

> **Status (1 Dec 2026): not active yet.** We're waiting until the name and brand are settled, so there's
> no domain yet. Development uses Supabase's built-in sender: about 2 emails an hour, only to Supabase org
> members. Use the 6-digit code or "I already have a code" to stay within that. Do the setup below before
> inviting anyone outside the Supabase team (beta carers, other family members).

## One-time setup (owner)

### 1. A domain Nell owns
Buy one from any registrar (about £5–15 a year). The sign-in emails will come from an address on it,
e.g. `no-reply@<domain>`. "Nell" still needs a trademark check (HANDOFF §13), so a domain you'd be
happy to keep for a while is fine; the sender can be changed later.

Without your own domain, inbox providers (Outlook, Gmail) can't confirm Brevo is allowed to send for
you, and sign-in emails go to spam or bounce.

### 2. Brevo account
Sign up at brevo.com on the free plan. In account settings, accept Brevo's **Data Processing
Agreement**: Brevo will hold carers' email addresses and delivery logs, so it is a data processor.
Note it in the DPIA vendor list.

### 3. Authenticate the domain in Brevo
Brevo → **Senders, Domains & Dedicated IPs → Domains → Add a domain**. Brevo shows DNS records to add
at your registrar. Typically:
- a TXT record with a Brevo verification code
- DKIM records (TXT or CNAME, as Brevo shows them)
- a DMARC TXT record on `_dmarc.<domain>`, if you don't have one (start with `v=DMARC1; p=none;`)

Add them exactly as shown, wait for DNS to update (minutes to a few hours), then press **Authenticate**.

### 4. Add the sender
Brevo → **Senders → Add a sender**. Name: `Nell`, email: `no-reply@<domain>`.

### 5. Get the SMTP details
Brevo → **SMTP & API → SMTP**:
- Server `smtp-relay.brevo.com`, port `587`
- Login: the SMTP login Brevo shows (not your account email)
- **Generate a new SMTP key** and name it `supabase-nell-dev`. Copy it once, straight into step 6. Don't
  save it anywhere else, and never commit it.

### 6. Point Supabase at Brevo
Supabase dashboard → **Authentication → Emails → SMTP Settings → Enable custom SMTP**:
| Field | Value |
| --- | --- |
| Sender email | `no-reply@<domain>` |
| Sender name | `Nell` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | Brevo SMTP login |
| Password | Brevo SMTP key |

### 7. Rate limit
Supabase → **Authentication → Rate Limits → Rate limit for sending emails**: custom SMTP lets you
raise it, so 30 an hour is plenty for development. The 60-second gap between requests for the same
address stays.

### 8. Email templates
Supabase → **Authentication → Emails → Templates**. Both **Magic link** and **Confirm signup** must
include the code for the app's "type the code" option:

```html
<p>Or type this code in the Nell app: <strong>{{ .Token }}</strong></p>
```

Copy follows `packages/copy` voice rules: plain words, name who it's from ("Nell"), nothing alarming.

### 9. Test
In the app, request a sign-in email and check that:
- it arrives in the inbox, not spam, from `Nell <no-reply@<domain>>`
- the code signs you in
- in Brevo → **Transactional → Logs**, the message shows as delivered

## Rotating or revoking
Brevo → SMTP & API → SMTP keys: create a new key, paste it into Supabase (step 6), then delete the old one.
