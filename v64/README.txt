KEN'S-WORLD V6.4: MODERATED COMMENTS AND REACTIONS

Repo: Srk9157/kens-world
Production site: https://kens-world.sitey.my
Supabase project: ken's-world-blog ONLY

READ FIRST:
- No existing posts/projects need editing.
- Keep SQL and this installer outside your commit.
- No NEW Vercel environment variables: reuses the existing Turnstile keys, CONTACT_HASH_SALT, service-role key.
- NEVER paste those secret values into GitHub.

INSTALL
1. GitHub Desktop: main -> Fetch/Pull. Create branch upgrade-v64-discussions.
2. Extract this ZIP to your Downloads folder.
3. Copy install_v64.py plus the ENTIRE app directory from this ZIP into your local repository root? NO: to avoid copying files individually, instead copy this WHOLE v64 folder into your repository root (kens-world/v64/).
4. Open PowerShell in the repository root and run: python v64/install_v64.py
5. Confirm that changes appear in GitHub Desktop. Commit only the eight changed website files listed below. Exclude the v64 folder and .v64-backup folder.
6. Deploy preview branch on Vercel and check that the page builds. DO NOT MERGE before confirming SQL migration is applied.
7. The SQL file is v64/sql/v64_comments_reactions.sql. It must be executed ONLY against ken's-world-blog in Supabase SQL Editor (or by ChatGPT when explicitly confirmed already applied).
8. Merge PR and test a new public comment, moderation, public visibility and anonymous like.

FILES COMMITTED
app/blog/[slug]/page.tsx
app/admin/studio.tsx
app/api/blog-interactions/route.ts
app/components/blog-discussion.tsx
app/components/blog-discussion.module.css
app/admin/comments/page.tsx
app/admin/comments/moderation.tsx
app/admin/comments/moderation.module.css

STEPS TO TEST
1. Visit a published blog article and click Like once (second click should not add a new like from the same IP).
2. Submit a 5+ character comment and complete Turnstile.
3. Confirm it DOES NOT show immediately to visitors.
4. Visit /admin/comments as admin, click Approve, then refresh the article. Comment becomes visible.
5. Click Hide and confirm the public comment disappears.
6. Check scheduled and draft articles: no public comments/reactions endpoint permitted until publish time.

SECURITY DESIGN
- Comments are moderated by default; no direct anonymous SELECT/INSERT privileges.
- Stored name and comment only. Fingerprints are salted, one-way IP hashes for rate limiting.
- 3 comments per IP per hour, 1 lifetime reaction per IP per post (shared-network users may be grouped).
- Turnstile verified server-side, not just client-side.
- Admin moderation uses existing Supabase authentication and owner-only RLS.
- No public email collection; visitor names are display names, not identity verification.
