# ken's-world V6.2 — Contact Page + Private Inbox

Tested against the GitHub main branch inspected on 2026-12-07.
This is a PATCH PACKAGE for the existing Next.js 15 + Supabase project. Do not replace your full repository.

## Features
- Public `/contact` page with responsive form.
- Server-side Cloudflare Turnstile verification (fails closed without keys), honeypot and text length validation.
- Atomic database-backed rate limiting: 5 submissions/hour per hashed IP, 3/hour per hashed email.
- Messages never readable publicly. `/admin/messages` uses `requireAdmin()`, with Supabase RLS owner-only SELECT/UPDATE/DELETE.
- Mark messages read/unread, open email replies, and delete messages.
- Contact link in header; Inbox link in Writing Studio. No change to existing articles or projects.

## Install (Windows)
1. In GitHub Desktop, Fetch origin and switch to `main`; Pull origin to bring in the latest successful merge.
2. Create a new branch from that latest `main`, named `upgrade-v6-contact`. Avoid using older branches (they cause merge conflicts).
3. Download this ZIP and extract it somewhere OUTSIDE the repository.
4. Copy the ENTIRE extracted `kens-world-v6-2-contact` folder into the ROOT of your cloned repo, next to `package.json`.
5. In File Explorer, open a PowerShell terminal at the repository root and run:
   `py kens-world-v6-2-contact/scripts/apply_contact.py`
6. Review changes in GitHub Desktop. Commit ONLY app/ changes, not the extracted package folder or any .env files.
7. Push the `upgrade-v6-contact` branch. Check the Vercel PREVIEW deployment (should compile without database keys); the contact form will show a not-configured message until keys are set.
8. DATABASE ALREADY PREPARED: ChatGPT applied and verified the migration on the existing `kens-world-blog` Supabase project on 2026-12-07. **Do not run the SQL file again.** It is included for audit and disaster recovery documentation.
9. Set environment variables in Vercel Project Settings → Environment Variables:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: Cloudflare Turnstile PUBLIC sitekey; can be exposed to browser.
   - `TURNSTILE_SECRET_KEY`: Cloudflare Turnstile SECRET key; server-only, NEVER NEXT_PUBLIC_ and NEVER commit.
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase's server-only service_role key, under Project Settings/API Keys. NEVER NEXT_PUBLIC_ or commit. Always use least required scope where supported.
   - `CONTACT_HASH_SALT`: generate a long random secret (32+ bytes). E.g. PowerShell:
       `-join ((1..64) | ForEach-Object { '0123456789abcdef'[(Get-Random -Maximum 16)] })`
     For stronger cryptographic randomness, use `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
   Existing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` stay unchanged.
10. In Cloudflare Dashboard → Turnstile, create widget with `kens-world.sitey.my`. If testing a custom Vercel preview domain, add that exact preview hostname to allowed hostnames in Turnstile too. Use the corresponding environment variables for Preview and Production, and redeploy after changing variables.
11. Test on the preview URL: `/contact` → send 1 test message → `/admin/messages` → mark it read and delete it. Check anonymous users cannot see `/admin/messages`.
12. Merge PR only after Preview is Ready and all checks pass. Verify public website and Contact navigation on mobile.

## Security and operations
- Public visitors cannot query `contact_messages` directly: RLS and SQL grants restrict it. Only the protected server route uses `service_role` after verifying Turnstile.
- Do not share or paste API secret keys into ChatGPT or public GitHub.
- Reply button opens your own mail client; no automatic email sending is included.
- Because IP headers can be proxy-dependent, for serious abuse add Vercel's edge/WAF rate limiting. The built-in DB limiter is additional protection and is not a full bot mitigation guarantee.
- Rate limit table grows over time; it can be pruned with a scheduled cleanup later.
- This migration is additive. Vercel code rollback will not roll back the database automatically.
