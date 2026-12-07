"""Install ken's-world V6.4 safely on a fresh branch off main."""
from pathlib import Path
import shutil, sys
root=Path.cwd()
source=Path(__file__).resolve().parent
article=root/'app/blog/[slug]/page.tsx'
studio=root/'app/admin/studio.tsx'
if not all(p.is_file() for p in (article,studio,root/'package.json')):
    sys.exit('ERROR: Run in the ken\'s-world root directory (beside package.json). No changes made.')
a=article.read_text(encoding='utf-8')
s=studio.read_text(encoding='utf-8')
if 'V6.4 DISCUSSIONS' in a or 'Comment Moderation ↗' in s:
    sys.exit('ERROR: V6.4 may already be installed. No changes made.')
needle="import { serverDb } from '@/lib/supabase';"
insert="import { serverDb } from '@/lib/supabase';\nimport BlogDiscussion from '@/app/components/blog-discussion'; // V6.4 DISCUSSIONS"
mark='      <div className="article-end">'
link='              <a href="/admin/messages" className="button">Contact Inbox ↗</a>'
for name,txt,term in [('article import',a,needle),('article discussion location',a,mark),('studio inbox link',s,link)]:
    n=txt.count(term)
    if n != 1:sys.exit(f'ERROR: Expected exactly one {name}; found {n}. No changes made.')
for relative in ['app/api/blog-interactions/route.ts','app/components/blog-discussion.tsx','app/components/blog-discussion.module.css','app/admin/comments/page.tsx','app/admin/comments/moderation.tsx','app/admin/comments/moderation.module.css']:
    if (root/relative).exists():sys.exit(f'ERROR: {relative} already exists. No changes made.')
a=a.replace(needle,insert,1).replace(mark,"      <BlogDiscussion postId={post.id} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''} />\n"+mark,1)
s=s.replace(link,link+'\n              <a href="/admin/comments" className="button">Comment Moderation ↗</a>',1)
backup=root/'.v64-backup'
backup.mkdir(exist_ok=True)
shutil.copy2(article,backup/'article-page.tsx')
shutil.copy2(studio,backup/'studio.tsx')
article.write_text(a,encoding='utf-8')
studio.write_text(s,encoding='utf-8')
for relative in ['app/api/blog-interactions/route.ts','app/components/blog-discussion.tsx','app/components/blog-discussion.module.css','app/admin/comments/page.tsx','app/admin/comments/moderation.tsx','app/admin/comments/moderation.module.css']:
    dest=root/relative
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(source/relative,dest)
print('V6.4 installed. Eight website files added or modified. Backup in .v64-backup (DO NOT COMMIT).')
