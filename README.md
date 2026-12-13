# LendLoop

**Borrow what you need. Lend what you don't.** A small tool-lending board for neighbours.

- **Next.js 16** (App Router, TypeScript, Tailwind) for the UI
- **Clerk** for sign-in
- **Convex** for data, business rules, access control and the HTTP endpoints n8n talks to
- **n8n** for notifications and daily overdue reminders, with **Mailpit** as a local inbox

## Live demo

**https://lendloop.adeamala.my.id**: sign in with Google or email (Clerk development instance, so you'll see a "Development mode" badge).

- It runs the same code as this repo: Convex Cloud (production deployment) for the backend, and the Next.js app and n8n on a small home server behind a Cloudflare Tunnel. Only n8n's `/webhook/*` path is public; the n8n editor and the inbox are private.
- Emails go to a private Mailpit inbox, not to your real address. You can still see each one on the loan as activity, e.g. "Request email sent this minute".
- Four demo neighbours (Maya, Tom, Priya and Sam) already have 15 tools listed across every category, with loans that are on loan, reserved, pending and one overdue. Priya is a trusted lender (★). To try both sides of a loan, sign in with two accounts (for example a second browser profile): list a tool with one, ask to borrow it with the other.
- The admin page needs the admin role, which is only granted from the CLI. Happy to grant it to your account if you'd like to try it.

## What it does

| Who | Can |
| --- | --- |
| Anyone | See the tools in the loop (name and category only) and sign in |
| Signed-in user | List tools (name, category, condition, description); edit or remove *their own* listings; browse all tools with availability and a category filter; ask to borrow a tool for a date range; approve or decline requests for *their* tools; mark *their* lent tools as returned; cancel *their* pending requests |
| Admin | Everything above, plus remove any listing, see all loans, mark a lender as **Trusted Lender** |

Views: **Browse**, **My listings**, **My requests**, **Incoming**, **Admin**. Each loan shows its recent automation
activity, e.g. "Approval email sent 3 minutes ago" or "Overdue reminder sent 2 days ago".

## Run it locally

Requirements: Node 20+, pnpm, Docker. Free Clerk account. No Convex account needed (local deployment).

```bash
pnpm install
```

**1. Clerk.** Create an application and activate the Convex integration (dashboard.clerk.com/apps/setup/convex) (this adds
`"aud": "convex"` to the session token). Then in **Configure → Sessions → Customize session token** add the two claims
LendLoop needs (the name is shown to neighbours, the email is used for notifications):

```json
{ "aud": "convex", "name": "{{user.full_name}}", "email": "{{user.primary_email_address}}" }
```

Copy the *Frontend API URL* and the API keys.

**2. Convex** (terminal 1, keep it running). The first run creates a local deployment and writes `.env.local`.

```bash
npx convex dev
```

It will report that `CLERK_JWT_ISSUER_DOMAIN` is not set. That's expected: in another terminal, set the
deployment's environment and it picks the change up by itself (the secret must match `automation/.env`, step 3):

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
npx convex env set AUTOMATION_HMAC_SECRET <openssl rand -hex 32>
npx convex env set N8N_LOAN_EVENT_WEBHOOK_URL http://127.0.0.1:5690/webhook/lendloop/loan-event
```

Add the Clerk keys to `.env.local` (see `.env.example`).

**3. n8n + Mailpit.**

```bash
cp automation/.env.example automation/.env   # fill in the same AUTOMATION_HMAC_SECRET + a new N8N_ENCRYPTION_KEY
./automation/setup.sh
```

This starts n8n on http://localhost:5690 and the test inbox on http://localhost:8029, creates the SMTP credential,
then imports and publishes the three workflows from `automation/workflows/`.

**4. App** (terminal 2):

```bash
pnpm dev
```

Open http://localhost:3000 and sign in. To make yourself admin (only possible from the CLI or dashboard):

```bash
npx convex run users:grantAdmin '{"email":"you@example.com"}'
```

Optional demo data (four neighbours, 15 tools, and loans in each state, including an overdue one for the reminder workflow; safe to run again):

```bash
npx convex run seed:demo
docker compose -f automation/docker-compose.yml run --rm --no-deps n8n execute --id=lendloopOverdue1
```

The reminder lands in Mailpit, and the loan shows "Reminder sent" in the app. Running it again sends nothing new.

**Tests**

```bash
pnpm test        # Convex functions: access rules, validation, HMAC, idempotent write-backs (convex-test)
pnpm typecheck
pnpm lint
```

## Architecture

```
 Browser (Next.js, Clerk session)
   │  Convex client (websocket, Clerk JWT)
   ▼
 Convex ───────────────────────────────────────────────────────────────┐
   queries / mutations       every call checks identity + role          │
   tools.* loans.* users.*   (convex/lib/auth.ts)                       │
   │                                                                    │
   │ loan status changes → scheduler → automation.deliverLoanEvent      │
   │   POST signed JSON ───────────────►  n8n "Loan notifications"      │
   │   retries 5× with backoff,          verify HMAC → 202 → email      │
   │   then records "failed"              → signed write-back ──────────┤
   │                                                                    │
   │ HTTP actions (convex/http.ts), HMAC required:                      │
   │   GET  /automation/overdue-loans ◄── n8n "Overdue reminders" daily │
   │   POST /automation/events        ◄── write-backs (idempotent)  ────┘
   │
   └ n8n "Error handler": any failed run → ops email with execution link
```

- **Next.js** is a client app. `src/proxy.ts` (Clerk) redirects signed-out users away from private pages, but that is
  only UX: every Convex function enforces access itself.
- **Convex** holds four tables: `users`, `tools`, `loans`, `automationEvents`. Loan status changes go through one
  function (`convex/lib/loanEvents.ts`), which also schedules the notification. A scheduled function only runs if
  the mutation commits, so a rejected change never sends an email.
- **n8n** never touches the database directly. It only calls the two signed HTTP endpoints.

## Access control

- Identity comes from the Clerk JWT that Convex verifies (`ctx.auth.getUserIdentity()`). The role and the Trusted
  Lender flag live in the Convex `users` table. Nothing from the client can set them.
- New users are always `user`. `users:grantAdmin` is an internal mutation: callable from the CLI or dashboard, not
  from a browser.
- Ownership is checked against the stored record, never a client-supplied owner id. Lender actions (approve,
  decline, mark returned) need `loan.lenderId === me`; borrower actions (cancel) need `loan.borrowerId === me`.
- "Not found" and "not yours" return the same error, so other people's ids can't be probed.
- Admins remove listings but can't edit them. A tool with an approved, unreturned loan can't be removed by anyone.

## Automation

**Signing (both directions).** `X-LendLoop-Timestamp: <unix seconds>` and
`X-LendLoop-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<raw body>")>`. The receiver recomputes it over
the raw bytes, compares in constant time, and rejects requests more than 5 minutes old. For GET the body is
empty. Convex uses Web Crypto (`convex/lib/hmac.ts`); n8n uses Node's `crypto` in a Code node.

**Secrets.** `AUTOMATION_HMAC_SECRET` is a Convex environment variable and an n8n container environment variable.
The SMTP login is an n8n credential created by `setup.sh` from a template. The exported workflow JSON holds only
`$env.AUTOMATION_HMAC_SECRET` and a credential id, never a value.

**Idempotency.** Every automation event has a deterministic key: `loan:<loanId>:<status>` for notifications (a loan
reaches each status at most once) and `overdue:<loanId>:<YYYY-MM-DD>` for reminders. `POST /automation/events`
inserts once per key. A repeat is a no-op, and a later `sent` may upgrade an earlier `failed` (for example after a
manual retry). The overdue endpoint leaves out loans already reminded today, so a re-run sends nothing new.

**Failures.**
- Convex → n8n: up to 5 attempts with 10 s / 1 min / 5 min / 30 min backoff on network errors, 5xx, 408 and 429.
  After that, or straight away on other 4xx errors, a `failed` event is recorded and shows on the loan.
- n8n answers `202` as soon as the event is verified. Delivery problems after that are n8n's to handle.
- Inside n8n: email nodes retry 3×. If the email still fails, the error branch records `failed` in Convex.
  Write-backs retry 4×; they are idempotent, so retrying is always safe.
- Any run that still fails triggers **LendLoop · Error handler**, which emails the ops inbox with the step, the
  error and a link to the execution. Nothing fails silently.

## Security and data minimisation

- **Public page:** tool name and category only. No owners, no descriptions.
- **Signed-in users** see lenders' display names, never emails.
- **Payloads to n8n** carry only what the email needs: recipient name and email, the other party's first name,
  tool name and dates. No user ids, no tool descriptions. The overdue endpoint returns borrower first name, email,
  tool name, due date and loan/key ids.
- **Automation is not a user route.** The HTTP endpoints accept only signed requests, cap the body at 10 kB, and
  validate every field, including that the idempotency key belongs to the loan id sent. n8n validates the signed
  payload again before using it.
- **Inputs are validated on the server:** text lengths, enum categories and conditions, real calendar dates, a start
  date that isn't in the past, at most 30 days, and no overlap with approved loans.
- **No secrets** in code, workflow JSON or the client bundle. `.env*` files are git-ignored except the examples.
- **Local only:** Docker ports bind to `127.0.0.1`. Mailpit catches every email, so nothing leaves the machine.

## What I'd change for production

- **Hosting:** a Convex cloud production deployment and a production Clerk instance (custom domain).
  n8n self-hosted with Postgres, behind HTTPS, with webhooks reachable only through the TLS endpoint.
- **Real delivery:** swap Mailpit for a transactional email provider (with SPF/DKIM) or Slack. Add an
  unsubscribe/notification preference per user.
- **Secrets:** a secrets manager and two HMAC keys at once (key id in a header) so the secret can be rotated
  without downtime.
- **Exactly-once notifications:** n8n answers 202 before sending, so a crash between "email sent" and write-back
  could, at worst, send a duplicate on a manual retry. In production I'd have n8n check the key in Convex before
  sending ("claim" step), or move sending into Convex with `@convex-dev/resend`, which is idempotent.
- **Scale:** the overdue endpoint returns at most 100 loans per run. At larger scale I'd page through it, or
  denormalise availability onto the tool instead of reading its approved loans on every list query.
- **Abuse protection:** rate limits on requests per user (`@convex-dev/rate-limiter`), and moderation/audit logs for
  admin actions.
- **Ops:** alert routing to Slack or PagerDuty, dashboards on failed `automationEvents`, and a scheduled
  "reconcile" job that re-sends events stuck in `failed`.
- **Testing:** Playwright end-to-end tests for the request → approve → return flow against a preview deployment.
- **Dates:** loans are calendar days in UTC. Real users would want their own time zone for "today" and "overdue".
