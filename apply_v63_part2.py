"""Safely install the V6.3 Part 2 UI patch after syncing the GitHub main branch.
Runs only against the observed V6.3 Part 1 studio.tsx structure; no partial writes.
"""
from pathlib import Path
import sys, shutil, re
root=Path.cwd()
studio=root/'app/admin/studio.tsx'
posts=root/'lib/posts.ts'
article=root/'app/blog/[slug]/page.tsx'
sitemap=root/'app/sitemap.ts'
if any(not p.is_file() for p in (studio,posts,article,sitemap,root/'package.json')):
    sys.exit('ERROR: Start PowerShell inside the ken\'s-world repository root.')
originals={p:p.read_text(encoding='utf-8') for p in (studio,posts,article,sitemap)}
if any('V6.3 PART 2' in t for t in originals.values()):
    sys.exit('ERROR: Part 2 code already exists. No files changed.')

def change(s, old, new, label):
    # Prefer exact replacement. If the editor has different indentation,
    # allow indentation differences ONLY at the start of each matched line.
    n = s.count(old)
    parts = old.split('\n')
    fragments = []
    for part in parts:
        indent = len(part) - len(part.lstrip(' '))
        fragments.append((r'^[ \t]*' if indent else '') + re.escape(part.lstrip(' ') if indent else part))
    pattern = re.compile(r'\r?\n'.join(fragments), re.MULTILINE)
    matches = list(pattern.finditer(s))
    if len(matches) != 1:
        if n == 1:
            return s.replace(old, new, 1)
        if label == 'draft status state':
            nearby = [line.strip()[:130] for line in s.splitlines() if 'draftStatus' in line or 'V6.3 DRAFT RECOVERY' in line]
            raise ValueError('The current Studio does not contain the V6.3 Part 1 draft status state. '
                             + f'Found {len(matches)} matches. Related lines: {nearby[:5]}. '
                             + 'Make sure your new branch starts from main after V6.3 Part 1 was merged. No files changed.')
        raise ValueError(f'Expected one {label}, found {len(matches)}. '
                         'The Studio code may have changed since this patch was made. No files changed.')
    match = matches[0]
    return s[:match.start()] + new + s[match.end():]
try:
 s=originals[studio]
 s=change(s, '  updated_at: string;\n};\n\ntype Panel', '''  updated_at: string;
  scheduled_at: string | null;
};

type PostRevision = {
  id: string; post_id: string; saved_at: string;
  title: string; slug: string; excerpt: string; content: string;
  category: string; tags: string[]; featured: boolean;
  cover_url: string | null; published: boolean; scheduled_at: string | null;
};

// V6.3 PART 2: all entered scheduling times are explicitly in Asia/Kolkata (UTC+05:30).
function asIstInput(value: string | null): string {
  if (!value) return '';
  const n = new Date(value).getTime();
  return Number.isFinite(n) ? new Date(n + 330 * 60000).toISOString().slice(0, 16) : '';
}
function statusOf(post: Post): string {
  if (!post.published) return 'DRAFT';
  if (post.scheduled_at && new Date(post.scheduled_at).getTime() > Date.now()) return 'SCHEDULED';
  return 'PUBLISHED';
}

type Panel''','post type')
 s=change(s,"  const [draftStatus, setDraftStatus] = useState('');",'''  const [draftStatus, setDraftStatus] = useState('');
  const [scheduleLocal, setScheduleLocal] = useState('');
  const [revisions, setRevisions] = useState<PostRevision[]>([]);
  const [revisionsBusy, setRevisionsBusy] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);''','draft status state')
 s=change(s,'''    setEditing(id);
    setPanel('articles');''','''    setEditing(id);
    setScheduleLocal(asIstInput(post?.scheduled_at ?? null));
    setRevisions([]);
    setShowRevisions(false);
    if (post) void loadRevisions(post.id);
    setPanel('articles');''','editor selection')
 s=change(s,'''  async function save(publish = form.published) {
    setBusy(true);''','''  async function loadRevisions(postId: string) {
    setRevisionsBusy(true);
    const { data, error } = await db.from('post_revisions').select('*')
      .eq('post_id', postId).order('saved_at', { ascending: false }).limit(50);
    setRevisionsBusy(false);
    if (error) { setMessage(`Could not load revisions: ${error.message}`); return; }
    setRevisions((data ?? []) as PostRevision[]);
  }

  function restoreRevision(revision: PostRevision) {
    if (!window.confirm(`Load this version from ${new Date(revision.saved_at).toLocaleString()} into the editor?\\n\\nThis does not change your live article until you save.`)) return;
    setForm({
      title: revision.title, slug: revision.slug, excerpt: revision.excerpt,
      content: revision.content, category: revision.category,
      tags: (revision.tags || []).join(', '), featured: revision.featured,
      cover_url: revision.cover_url || '', published: false,
    });
    setScheduleLocal('');
    setPreview(false);
    setMessage('Earlier version loaded. Click Save draft to preserve it, or Publish to make it live.');
    setShowRevisions(false);
  }

  // mode: draft (private), now (public immediately), scheduled (private until chosen time).
  async function save(mode: 'draft' | 'now' | 'scheduled' = 'draft') {
    setBusy(true);''','save function signature')
 s=change(s,'''    const payload = {
      ...form,
      tags:''','''    let scheduledAt: string | null = null;
    if (mode === 'scheduled') {
      if (!scheduleLocal) {
        setMessage('Select a future date and time (IST) before scheduling.');
        setBusy(false);
        return;
      }
      const candidate = new Date(`${scheduleLocal}:00+05:30`);
      if (!Number.isFinite(candidate.getTime()) || candidate.getTime() <= Date.now() + 60_000) {
        setMessage('Choose an IST time at least one minute in the future.');
        setBusy(false);
        return;
      }
      scheduledAt = candidate.toISOString();
    }
    const payload = {
      ...form,
      scheduled_at: scheduledAt,
      tags:''','schedule validation')
 s=change(s,'''      published: publish,
      cover_url:''','''      published: mode !== 'draft',
      cover_url:''','publication mode')
 s=change(s,'''    resetLocalDraft(editing!);
    setPosts((old) => [result.data,''','''    resetLocalDraft(editing!);
    setRevisions([]);
    setPosts((old) => [result.data,''','after save revisions')
 s=change(s,'''                    <span className="eyebrow">{post.published ? '● PUBLISHED' : '○ DRAFT'} · {post.category}{post.featured ? ' · ★ FEATURED' : ''}</span>''','''                    <span className="eyebrow">{statusOf(post)} · {post.category}{post.featured ? ' · ★ FEATURED' : ''}</span>
                    {post.scheduled_at && post.published && new Date(post.scheduled_at).getTime() > Date.now() &&
                      <p className="muted">Goes live {new Date(post.scheduled_at).toLocaleString('en-IN', {timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST</p>}''','article list status')
 s=change(s,'''              <button type="button" className="secondary" disabled={busy} onClick={() => save(false)}>Save draft</button>
              <button type="button" className="button" disabled={busy} onClick={() => save(true)}>{busy ? 'Saving…' : 'Publish ↗'}</button>''','''              <button type="button" className="secondary" disabled={busy} onClick={() => save('draft')}>Save draft</button>
              <button type="button" className="secondary" disabled={busy} onClick={() => save('scheduled')}>Schedule</button>
              <button type="button" className="button" disabled={busy} onClick={() => save('now')}>{busy ? 'Saving…' : 'Publish now ↗'}</button>''','toolbar actions')
 s=change(s,'''          {message && <p role="alert" className="error">{message}</p>}
           <p className="draft-status"''','''          {message && <p role="alert" className="error">{message}</p>}
          <div className="schedule-options" style={{padding:'14px 0',display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
            <label htmlFor="scheduled-ist">Schedule release (IST):</label>
            <input id="scheduled-ist" type="datetime-local" value={scheduleLocal}
              onChange={(event) => setScheduleLocal(event.target.value)} />
            <span className="muted">Save draft keeps private · Schedule waits until selected time · Publish now goes live immediately</span>
          </div>
          {editing !== 'new' && <section style={{paddingBottom:12}}>
            <button type="button" className="secondary" onClick={() => setShowRevisions(value => !value)}>
              {showRevisions ? 'Hide revision history' : 'Revision history'} ({revisions.length})
            </button>
            {showRevisions && <div className="settings-panel" style={{marginTop:12,padding:16}}>
              <h3>Earlier saved versions</h3>
              {revisionsBusy && <p>Loading revisions…</p>}
              {!revisionsBusy && revisions.length === 0 && <p>No earlier versions yet. Your next update creates the first revision.</p>}
              {revisions.map(revision => <div key={revision.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'10px 0',borderBottom:'1px solid var(--line)'}}>
                <div><strong>{revision.title}</strong><p className="muted">{new Date(revision.saved_at).toLocaleString('en-IN', {timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST</p></div>
                <button type="button" className="secondary" onClick={() => restoreRevision(revision)}>Load into editor</button>
              </div>)}
            </div>}
          </section>}
          <p className="draft-status"''','schedule controls')
 # Remove stale warning implying browser-only save can schedule; further updated use.
 out={studio:s}
 p=originals[posts]
 p=change(p,'''published: boolean; created_at: string; updated_at: string;''','''published: boolean; scheduled_at: string | null; created_at: string; updated_at: string;''','post listing type')
 p=change(p,'''    .order('created_at', { ascending: false });''','''    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`)
    .order('created_at', { ascending: false }); // V6.3 PART 2''','post listing visibility')
 out[posts]=p
 a=originals[article]
 a=change(a,'''    .eq('published', true)
    .maybeSingle();''','''    .eq('published', true)
    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`) // V6.3 PART 2
    .maybeSingle();''','article visibility')
 out[article]=a
 m=originals[sitemap]
 m=change(m,'''    .eq('published', true);''','''    .eq('published', true)
    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`); // V6.3 PART 2''','sitemap visibility')
 out[sitemap]=m
except ValueError as e:
 sys.exit('ERROR: '+str(e))
for path,content in out.items():
 backup=path.with_suffix(path.suffix+'.v63p2-backup')
 shutil.copy2(path,backup)
 path.write_text(content,encoding='utf-8')
print('SUCCESS: V6.3 Part 2 patch installed in 4 files. Do not commit *.v63p2-backup.')
