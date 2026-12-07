'use client';

import { useEffect, useRef, useState } from 'react';
import { browserDb } from '@/lib/supabase-browser';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { SiteContent } from '@/lib/site-content';
import { SOCIAL_PLATFORMS, type SocialItem } from '@/lib/socials';
import { SocialIcon } from '@/app/components/social-icon';

type Post = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  featured: boolean;
  cover_url: string | null;
  published: boolean;
  updated_at: string;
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

type Panel = 'articles' | 'pages' | 'socials';

const blank = {
  title: '',
  slug: '',
  excerpt: '',
  content: '',
  category: 'Ideas',
  tags: '',
  featured: false,
  cover_url: '',
  published: false,
};

const homepageFields: { key: keyof SiteContent; label: string; multiline?: boolean }[] = [
  { key: 'heroEyebrow', label: 'Small label above welcome' },
  { key: 'heroKicker', label: 'Small label on the right' },
  { key: 'heroIntro', label: 'Welcome headline – first part' },
  { key: 'heroAccent', label: 'Welcome headline – purple part' },
  { key: 'heroSecondLine', label: 'Second headline – first part' },
  { key: 'heroSecondAccent', label: 'Second headline – purple part' },
  { key: 'heroDescription', label: 'Intro paragraph', multiline: true },
  { key: 'journalEyebrow', label: 'Journal section small label' },
  { key: 'journalHeading', label: 'Journal section heading' },
];

const aboutFields: { key: keyof SiteContent; label: string; multiline?: boolean }[] = [
  { key: 'aboutEyebrow', label: 'About section small label' },
  { key: 'aboutHeading', label: 'About heading – first line' },
  { key: 'aboutAccent', label: 'About heading – purple line' },
  { key: 'aboutDescription', label: 'About paragraph', multiline: true },
];

export default function Studio({
  initial,
  initialSocials,
  initialContent,
}: {
  initial: Post[];
  initialSocials: SocialItem[];
  initialContent: SiteContent;
}) {
  const router = useRouter();
  const db = browserDb();
  const [posts, setPosts] = useState(initial);
  const [socials, setSocials] = useState<SocialItem[]>(initialSocials);
  const [siteContent, setSiteContent] = useState<SiteContent>(initialContent);
  const [panel, setPanel] = useState<Panel>('articles');
  const [settingsMessage, setSettingsMessage] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ ...blank });
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  // V6.3 DRAFT RECOVERY: only saved in this browser; never auto-published.
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const [livePreview, setLivePreview] = useState(true);
  const [draftStatus, setDraftStatus] = useState('');
  const [scheduleLocal, setScheduleLocal] = useState('');
  const [revisions, setRevisions] = useState<PostRevision[]>([]);
  const [revisionsBusy, setRevisionsBusy] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);

  useEffect(() => {
    if (editing === null) return;
    const key = `kens-world-draft-v63:${editing}`;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(key, JSON.stringify({ version: 1, form, savedAt: Date.now() }));
        setDraftStatus('Autosaved in this browser');
      } catch {
        setDraftStatus('Browser autosave unavailable — use Save draft');
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [editing, form]);

  function resetLocalDraft(id: string) {
    try { window.localStorage.removeItem(`kens-world-draft-v63:${id}`); } catch { /* Storage may be disabled. */ }
  }

  function recoverLocalDraft(id: string, original: typeof blank): typeof blank {
    try {
      const raw = window.localStorage.getItem(`kens-world-draft-v63:${id}`);
      if (!raw) return original;
      const saved = JSON.parse(raw) as { form?: Partial<typeof blank>; savedAt?: number };
      if (!saved.form || typeof saved.form !== 'object' || typeof saved.form.content !== 'string') return original;
      const candidate = { ...original, ...saved.form };
      const changed = JSON.stringify(candidate) !== JSON.stringify(original);
      if (!changed) return original;
      const when = saved.savedAt ? new Date(saved.savedAt).toLocaleString() : 'an earlier session';
      if (window.confirm(`A browser-only draft from ${when} was found. Restore it?\n\nCancel will keep the version currently saved to the website.`)) {
        setDraftStatus('Recovered local draft — click Save draft to store it online');
        return candidate;
      }
      resetLocalDraft(id);
    } catch { /* Invalid draft cannot break the editor. */ }
    return original;
  }

  function applyFormat(before: string, after = '', fallback = 'Your text') {
    const el = editorRef.current;
    if (!el) {
      setForm(old => ({ ...old, content: `${old.content}\n${before}${fallback}${after}\n` }));
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = form.content.slice(start, end) || fallback;
    const next = form.content.slice(0, start) + before + selected + after + form.content.slice(end);
    field('content', next);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  }


  function choosePanel(next: Panel) {
    setPanel(next);
    setSettingsMessage('');
    setMessage('');
  }

  function edit(post?: Post) {
    const id = post?.id || 'new';
    const original = post
      ? {
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt,
          content: post.content,
          category: post.category,
          tags: (post.tags ?? []).join(', '),
          featured: Boolean(post.featured),
          cover_url: post.cover_url || '',
          published: post.published,
        }
      : { ...blank };
    setEditing(id);
    setScheduleLocal(asIstInput(post?.scheduled_at ?? null));
    setRevisions([]);
    setShowRevisions(false);
    if (post) void loadRevisions(post.id);
    setPanel('articles');
    setDraftStatus('');
    setForm(recoverLocalDraft(id, original));
    setMessage('');
    setPreview(false);
  }

  function field(name: keyof typeof blank, value: string | boolean) {
    setForm((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'title' && editing === 'new'
        ? {
            slug: String(value)
              .toLowerCase()
              .normalize('NFKD')
              .replace(/[^a-z0-9 ]/g, '')
              .trim()
              .replace(/\s+/g, '-'),
          }
        : {}),
    }));
  }

  async function loadRevisions(postId: string) {
    setRevisionsBusy(true);
    const { data, error } = await db.from('post_revisions').select('*')
      .eq('post_id', postId).order('saved_at', { ascending: false }).limit(50);
    setRevisionsBusy(false);
    if (error) { setMessage(`Could not load revisions: ${error.message}`); return; }
    setRevisions((data ?? []) as PostRevision[]);
  }

  function restoreRevision(revision: PostRevision) {
    if (!window.confirm(`Load this version from ${new Date(revision.saved_at).toLocaleString()} into the editor?\n\nThis does not change your live article until you save.`)) return;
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
    setBusy(true);
    setMessage('');
    let scheduledAt: string | null = null;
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
      tags: [...new Set(form.tags.split(',').map(tag => tag.trim()).filter(Boolean))].slice(0, 15),
      featured: form.featured,
      published: mode !== 'draft',
      cover_url: form.cover_url || null,
      slug: form.slug.trim().toLowerCase(),
    };
    if (!payload.title.trim() || !payload.slug || !payload.content.trim()) {
      setMessage('Title, URL slug, and article content are required.');
      setBusy(false);
      return;
    }
    const result =
      editing === 'new'
        ? await db.from('posts').insert(payload).select().single()
        : await db.from('posts').update(payload).eq('id', editing).select().single();
    setBusy(false);
    if (result.error) {
      setMessage(result.error.message);
      return;
    }
    resetLocalDraft(editing!);
    setRevisions([]);
    setPosts((old) => [result.data, ...old.filter((item) => item.id !== result.data.id)]);
    setEditing(null);
    router.refresh();
  }

  async function upload(file: File, inline: boolean) {
    setBusy(true);
    setMessage('');
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
      setMessage('Choose a PNG, JPG, WebP or GIF under 5 MB.');
      setBusy(false);
      return;
    }
    const extension = ({
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
    } as Record<string, string>)[file.type];
    const path = `${crypto.randomUUID()}.${extension}`;
    const { error } = await db.storage.from('blog-images').upload(path, file, { contentType: file.type });
    if (error) {
      setMessage(error.message);
    } else {
      const { data } = db.storage.from('blog-images').getPublicUrl(path);
      if (inline) {
        setForm((old) => ({
          ...old,
          content: `${old.content}\n\n![${file.name.replace(/[\[\]]/g, '')}](${data.publicUrl})\n`,
        }));
        setMessage('Image inserted into your article.');
      } else {
        field('cover_url', data.publicUrl);
      }
    }
    setBusy(false);
  }

  function updateSocial(id: string, patch: Partial<SocialItem>) {
    setSocials((old) => old.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function addSocial() {
    setSocials((old) => [
      ...old,
      { id: crypto.randomUUID(), platform: 'custom', label: '', url: '', icon_url: null },
    ]);
    setSettingsMessage('');
  }

  function moveSocial(index: number, offset: -1 | 1) {
    setSocials((old) => {
      const next = [...old];
      const otherIndex = index + offset;
      if (otherIndex < 0 || otherIndex >= next.length) return old;
      [next[index], next[otherIndex]] = [next[otherIndex], next[index]];
      return next;
    });
  }

  async function uploadSocialIcon(id: string, file: File) {
    setSettingsMessage('');
    const types: Record<string, string> = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    if (!types[file.type] || file.size > 1024 * 1024) {
      setSettingsMessage('Use a PNG, JPG, WebP or GIF icon under 1 MB. SVG uploads are not supported.');
      return;
    }
    setBusy(true);
    try {
      const path = `social-icons/${crypto.randomUUID()}.${types[file.type]}`;
      const { error } = await db.storage.from('blog-images').upload(path, file, { contentType: file.type });
      if (error) {
        setSettingsMessage(`Image upload failed: ${error.message}`);
        return;
      }
      const { data } = db.storage.from('blog-images').getPublicUrl(path);
      updateSocial(id, { icon_url: data.publicUrl });
      setSettingsMessage('Icon uploaded. Click Save social links to publish it.');
    } catch (error) {
      setSettingsMessage(`Image upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveSocials() {
    setSettingsMessage('');
    if (socials.length > 40) {
      setSettingsMessage('Please keep the list under 40 links.');
      return;
    }
    const cleaned: SocialItem[] = [];
    for (const item of socials) {
      const label = item.label.trim();
      const url = item.url.trim();
      if (!label || !url) {
        setSettingsMessage('Each social link needs a name and a complete HTTPS URL. Remove unused rows before saving.');
        return;
      }
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') throw new Error('HTTPS only');
        cleaned.push({
          id: item.id,
          platform: item.platform,
          label: label.slice(0, 80),
          url: parsed.toString(),
          icon_url: item.icon_url,
        });
      } catch {
        setSettingsMessage(`Please enter a complete HTTPS URL for ${label}.`);
        return;
      }
    }
    setBusy(true);
    const { error } = await db
      .from('site_settings')
      .update({ social_items: cleaned })
      .eq('id', 1)
      .select('id')
      .single();
    setBusy(false);
    setSettingsMessage(
      error
        ? `Could not save: ${error.message}. Ensure you ran upgrade-social-icons.sql in Supabase.`
        : 'Social links saved! Refresh your public blog to see the icons.'
    );
    if (!error) router.refresh();
  }

  async function saveSiteContent() {
    setSettingsMessage('');
    setBusy(true);
    const { error } = await db
      .from('site_settings')
      .update({ site_content: siteContent })
      .eq('id', 1)
      .select('id')
      .single();
    setBusy(false);
    setSettingsMessage(
      error
        ? `Could not save: ${error.message}. Make sure you ran upgrade-journal-about.sql in Supabase.`
        : 'Journal and About saved! Open your public homepage to see the changes.'
    );
    if (!error) router.refresh();
  }

  function insertMarkdown(before: string, after = '') {
    applyFormat(before, after);
  }

  async function remove(post: Post) {
    if (!confirm('Permanently delete this article?')) return;
    const { error } = await db.from('posts').delete().eq('id', post.id);
    if (error) {
      setMessage(error.message);
      return;
    }
    setPosts((old) => old.filter((item) => item.id !== post.id));
    router.refresh();
  }

  async function logout() {
    await db.auth.signOut();
    window.location.assign('/login');
  }

  function contentFields(fields: typeof homepageFields) {
    return fields.map(({ key, label, multiline }) => (
      <label key={key} className={multiline ? 'span-all' : undefined}>
        {label.toUpperCase()}
        {multiline ? (
          <textarea
            rows={3}
            value={siteContent[key]}
            onChange={(event) => setSiteContent((old) => ({ ...old, [key]: event.target.value }))}
            maxLength={2500}
          />
        ) : (
          <input
            type="text"
            value={siteContent[key]}
            onChange={(event) => setSiteContent((old) => ({ ...old, [key]: event.target.value }))}
            maxLength={160}
          />
        )}
      </label>
    ));
  }

  return (
    <main className="studio">
      <div className="studio-top">
        <div>
          <span className="eyebrow">PRIVATE WORKSPACE</span>
          <h1>Writing Studio<span className="accent">.</span></h1>
        </div>
        <div className="studio-actions">
          <a href="/" target="_blank" rel="noopener noreferrer">View website ↗</a>
          <button className="secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </div>

      {editing === null ? (
        <>
          <div className="studio-bar">
            <p>{posts.length} articles · {posts.filter((post) => post.published).length} published</p>
            <div className="studio-tabs" aria-label="Writing Studio sections">
              <a href="/admin/dashboard" className="button">Dashboard ↗</a>
              <button type="button" className="secondary" aria-current={panel === 'articles' ? 'page' : undefined} onClick={() => choosePanel('articles')}>Articles</button>
              <button type="button" className="secondary" aria-current={panel === 'pages' ? 'page' : undefined} onClick={() => choosePanel('pages')}>✎ Journal &amp; About</button>
              <button type="button" className="secondary" aria-current={panel === 'socials' ? 'page' : undefined} onClick={() => choosePanel('socials')}>⚙ Social links</button>
              <a href="/admin/messages" className="button">Contact Inbox ↗</a>
              <a href="/admin/comments" className="button">Comment Moderation ↗</a>
              <a href="/admin/projects" className="button">
  Projects Studio ↗
</a>
              <button type="button" className="button" onClick={() => edit()}>+ New article</button>
            </div>
          </div>

          {message && <p role="alert" className="error">{message}</p>}

          {panel === 'pages' && (
            <section className="settings-panel">
              <span className="eyebrow">WEBSITE SETTINGS / HOMEPAGE</span>
              <h2>Journal &amp; About</h2>
              <p className="settings-intro">Edit the text shown on your homepage. These changes do not edit, delete or unpublish your articles.</p>
              <h3>Welcome &amp; Journal</h3>
              <div className="settings-grid">{contentFields(homepageFields)}</div>
              <h3>About section</h3>
              <div className="settings-grid">{contentFields(aboutFields)}</div>
              <div className="settings-actions">
                <button type="button" className="button" disabled={busy} onClick={saveSiteContent}>
                  {busy ? 'Saving…' : 'Save Journal & About'}
                </button>
                <a href="/" target="_blank" rel="noopener noreferrer">Preview public homepage ↗</a>
                {settingsMessage && <p role="status">{settingsMessage}</p>}
              </div>
            </section>
          )}

          {panel === 'socials' && (
            <section className="settings-panel">
              <span className="eyebrow">WEBSITE SETTINGS</span>
              <h2>Your social connections</h2>
              <p className="settings-intro">Choose a known platform for its official-style icon. Choose Other / Custom to add any website and upload your own icon. Drag-free order controls work on mobile too. Changes go live after you click Save.</p>
              <div className="social-edit-list">
                {socials.map((item, index) => (
                  <div className="social-edit-card" key={item.id}>
                    <div className="social-edit-top">
                      <div className="social-edit-preview"><SocialIcon platform={item.platform} iconUrl={item.icon_url} /><span>{item.label || 'New link'}</span></div>
                      <div className="social-edit-controls">
                        <button className="secondary" type="button" aria-label={`Move ${item.label || 'link'} up`} disabled={busy || index === 0} onClick={() => moveSocial(index, -1)}>↑</button>
                        <button className="secondary" type="button" aria-label={`Move ${item.label || 'link'} down`} disabled={busy || index === socials.length - 1} onClick={() => moveSocial(index, 1)}>↓</button>
                        <button className="danger" type="button" disabled={busy} onClick={() => setSocials((old) => old.filter((entry) => entry.id !== item.id))}>Remove</button>
                      </div>
                    </div>
                    <div className="settings-grid social-edit-fields">
                      <label>
                        ICON / PLATFORM
                        <select value={item.platform} onChange={(event) => {
                          const platform = event.target.value;
                          const label = SOCIAL_PLATFORMS.find((entry) => entry.value === platform)?.label || '';
                          updateSocial(item.id, { platform, label: item.label.trim() || label });
                        }}>
                          {SOCIAL_PLATFORMS.map((platform) => <option value={platform.value} key={platform.value}>{platform.label}</option>)}
                        </select>
                      </label>
                      <label>
                        DISPLAY NAME
                        <input value={item.label} maxLength={80} placeholder="e.g. My portfolio" onChange={(event) => updateSocial(item.id, { label: event.target.value })} />
                      </label>
                      <label className="span-all">
                        LINK (HTTPS)
                        <input type="url" value={item.url} placeholder="https://example.com/myprofile" onChange={(event) => updateSocial(item.id, { url: event.target.value })} />
                      </label>
                    </div>
                    <div className="social-icon-controls">
                      <label className="upload-control">
                        {item.icon_url ? 'Replace custom image' : 'Upload custom icon (optional)'}
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={(event) => {const file = event.target.files?.[0]; if (file) void uploadSocialIcon(item.id, file); event.target.value = '';}} />
                      </label>
                      {item.icon_url && <button type="button" className="secondary" disabled={busy} onClick={() => updateSocial(item.id, { icon_url: null })}>Use default icon</button>}
                      <span className="muted">PNG/JPG/WebP/GIF, up to 1 MB · public image</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="settings-actions">
                <button className="secondary" type="button" disabled={busy} onClick={addSocial}>+ Add another social link</button>
                <button className="button" type="button" disabled={busy} onClick={saveSocials}>Save social links</button>
                {settingsMessage && <p role="status">{settingsMessage}</p>}
              </div>
            </section>
          )}

          {panel === 'articles' && (
            <div className="studio-list">
              {posts.map((post) => (
                <div className="studio-item" key={post.id}>
                  <div>
                    <span className="eyebrow">{statusOf(post)} · {post.category}{post.featured ? ' · ★ FEATURED' : ''}</span>
                    {post.scheduled_at && post.published && new Date(post.scheduled_at).getTime() > Date.now() &&
                      <p className="muted">Goes live {new Date(post.scheduled_at).toLocaleString('en-IN', {timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST</p>}
                    <h3>{post.title}</h3>
                    <p>/blog/{post.slug}</p>
                  </div>
                  <div>
                    <button type="button" className="secondary" onClick={() => edit(post)}>Edit</button>
                    <button type="button" className="danger" onClick={() => remove(post)}>Delete</button>
                  </div>
                </div>
              ))}
              {posts.length === 0 && (
                <div className="empty">
                  <h3>Your stories begin here.</h3>
                  <p>Create a draft or publish your first article.</p>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="editor">
          <div className="editor-toolbar">
            <button type="button" className="secondary" onClick={() => setEditing(null)}>← Articles</button>
            <div>
              <button type="button" className="secondary" onClick={() => setPreview((old) => !old)}>{preview ? 'Edit' : 'Preview'}</button>
              <button type="button" className="secondary" disabled={busy} onClick={() => save('draft')}>Save draft</button>
              <button type="button" className="secondary" disabled={busy} onClick={() => save('scheduled')}>Schedule</button>
              <button type="button" className="button" disabled={busy} onClick={() => save('now')}>{busy ? 'Saving…' : 'Publish now ↗'}</button>
            </div>
          </div>
          {message && <p role="alert" className="error">{message}</p>}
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
          <p className="draft-status" role="status">{draftStatus || "Changes are not published until you click Publish."} · Browser autosave is not an online backup.</p>
          {preview ? (
            <article className="prose">
              <h1>{form.title}</h1>
              {form.cover_url && <img src={form.cover_url} alt="Cover preview" />}
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{form.content}</ReactMarkdown>
            </article>
          ) : (
            <div className="editor-fields">
              <label>ARTICLE TITLE<input value={form.title} onChange={(event) => field('title', event.target.value)} placeholder="Give your story a title" /></label>
              <label>URL SLUG<input value={form.slug} onChange={(event) => field('slug', event.target.value)} placeholder="my-story" /></label>
              <label>SHORT DESCRIPTION<textarea rows={2} value={form.excerpt} onChange={(event) => field('excerpt', event.target.value)} placeholder="A short introduction for the homepage" /></label>
              <label>CATEGORY<input value={form.category} onChange={(event) => field('category', event.target.value)} placeholder="e.g. Technology" /></label>
              <label>TAGS (SEPARATE WITH COMMAS)<input value={form.tags} onChange={(event) => field('tags', event.target.value)} placeholder="e.g. Space, Rust, Research" /></label>
              <label style={{display:'flex', alignItems:'center', gap:12, fontSize:12, letterSpacing:0}}>
                <input type="checkbox" style={{width:18,height:18}} checked={form.featured} onChange={(event) => field('featured', event.target.checked)} />
                Feature this article prominently on the homepage
              </label>
              <label>
                COVER IMAGE <span className="muted">(max 5 MB)</span>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) upload(file, false); event.target.value = ''; }} />
                {form.cover_url && <img className="cover-preview" src={form.cover_url} alt="Cover preview" />}
              </label>
              <div className="editor-help">
                <button type="button" className="secondary" onClick={() => insertMarkdown('## ')}>+ Heading</button>
                <button type="button" className="secondary" onClick={() => insertMarkdown('**', '**')}>+ Bold</button>
                <button type="button" className="secondary" onClick={() => insertMarkdown('> ')}>+ Quote</button>
                <button type="button" className="secondary" onClick={() => insertMarkdown('- ')}>+ List</button>
                <button type="button" className="secondary" onClick={() => applyFormat('*','*')}>+ Italic</button>
                <button type="button" className="secondary" onClick={() => applyFormat('[','](https://example.com)','Link text')}>+ Link</button>
                <button type="button" className="secondary" onClick={() => applyFormat('`','`','code')}>+ Code</button>
                <button type="button" className="secondary" onClick={() => applyFormat('- [ ] ','','Task')}>+ Checklist</button>
                <button type="button" className="secondary" onClick={() => applyFormat('| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n','','')}>+ Table</button>
                <label className="upload-control">
                  + Insert image
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) upload(file, true); event.target.value = ''; }} />
                </label>
              </div>
              <label>
                ARTICLE BODY <span className="muted">Markdown supported · # headings · **bold** · ![alt](image-url)</span>
                <textarea ref={editorRef} className="body-editor" value={form.content} onChange={(event) => field('content', event.target.value)} placeholder={'# Your first heading\n\nStart writing your story...'} rows={20} />
              </label>
              <p className="muted">Highlight some text before clicking a formatting button. Use “Insert image” to upload a photo into your article.</p>
               <label className="live-preview-switch">
                 <input type="checkbox" checked={livePreview} onChange={(event) => setLivePreview(event.target.checked)} />
                 Live formatted preview
               </label>
               {livePreview && <section className="studio-live-preview" aria-label="Live article preview">
                 <span className="eyebrow">LIVE PREVIEW</span>
                 <div className="prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{form.content || '*Start writing to preview your article.*'}</ReactMarkdown></div>
               </section>}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
