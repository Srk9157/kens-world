from pathlib import Path
import sys, shutil
repo=Path.cwd()
studio=repo/'app/admin/studio.tsx'
css=repo/'app/globals.css'
if not studio.is_file() or not css.is_file() or not (repo/'package.json').is_file():
    sys.exit('ERROR: Run this script in the ken\'s-world root folder beside package.json')
s=studio.read_text(encoding='utf-8'); c=css.read_text(encoding='utf-8')
if 'V6.3 DRAFT RECOVERY' in s or 'V6.3 EDITOR' in c:
    sys.exit('Already installed or partially installed. No changes made.')

def replace_once(text, old, new, label):
    count=text.count(old)
    if count!=1: sys.exit(f'ERROR: Expected exactly one {label}; found {count}. No files changed. Branch may be different; do not force apply.')
    return text.replace(old,new,1)

s=replace_once(s,"import { useState } from 'react';", "import { useEffect, useRef, useState } from 'react';",'React import')
s=replace_once(s,"  const [message, setMessage] = useState('');", """  const [message, setMessage] = useState('');
  // V6.3 DRAFT RECOVERY: only saved in this browser; never auto-published.
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const [livePreview, setLivePreview] = useState(true);
  const [draftStatus, setDraftStatus] = useState('');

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
      if (window.confirm(`A browser-only draft from ${when} was found. Restore it?\\n\\nCancel will keep the version currently saved to the website.`)) {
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
      setForm(old => ({ ...old, content: `${old.content}\\n${before}${fallback}${after}\\n` }));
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
""",'message state')
start=s.index('  function edit(post?: Post) {')
end=s.index('\n  function field(',start)
s=s[:start]+"""  function edit(post?: Post) {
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
    setPanel('articles');
    setDraftStatus('');
    setForm(recoverLocalDraft(id, original));
    setMessage('');
    setPreview(false);
  }
"""+s[end:]
s=replace_once(s,"    setPosts((old) => [result.data, ...old.filter((item) => item.id !== result.data.id)]);\n    setEditing(null);", "    resetLocalDraft(editing!);\n    setPosts((old) => [result.data, ...old.filter((item) => item.id !== result.data.id)]);\n    setEditing(null);",'save draft success')
s=replace_once(s,"  function insertMarkdown(before: string, after = '') {\n    setForm((old) => ({ ...old, content: `${old.content}\\n${before}Your text${after}\\n` }));\n  }", "  function insertMarkdown(before: string, after = '') {\n    applyFormat(before, after);\n  }",'markdown helper')

s=replace_once(s,'           {message && <p role="alert" className="error">{message}</p>}', '           {message && <p role="alert" className="error">{message}</p>}', 'message display') if False else s
s=replace_once(s,'          {message && <p role="alert" className="error">{message}</p>}\n          {preview ? (', '          {message && <p role="alert" className="error">{message}</p>}\n           <p className="draft-status" role="status">{draftStatus || "Changes are not published until you click Publish."} · Browser autosave is not an online backup.</p>\n          {preview ? (', 'editor status')
s=replace_once(s,"                <button type=\"button\" className=\"secondary\" onClick={() => insertMarkdown('- ')}>+ List</button>", """                <button type="button" className="secondary" onClick={() => insertMarkdown('- ')}>+ List</button>
                <button type="button" className="secondary" onClick={() => applyFormat('*','*')}>+ Italic</button>
                <button type="button" className="secondary" onClick={() => applyFormat('[','](https://example.com)','Link text')}>+ Link</button>
                <button type="button" className="secondary" onClick={() => applyFormat('`','`','code')}>+ Code</button>
                <button type="button" className="secondary" onClick={() => applyFormat('- [ ] ','','Task')}>+ Checklist</button>
                <button type="button" className="secondary" onClick={() => applyFormat('| Column 1 | Column 2 |\\n| --- | --- |\\n| Value 1 | Value 2 |\\n','','')}>+ Table</button>""",'new format buttons')
s=replace_once(s,"                <textarea className=\"body-editor\" value={form.content} onChange={(event) => field('content', event.target.value)} placeholder={'# Your first heading\\n\\nStart writing your story...'} rows={20} />", """                <textarea ref={editorRef} className="body-editor" value={form.content} onChange={(event) => field('content', event.target.value)} placeholder={'# Your first heading\\n\\nStart writing your story...'} rows={20} />""", 'editor textarea')
s=replace_once(s,'              <p className="muted">Use “Insert image” to upload a photo into your article; move its Markdown line to the desired position.</p>', """              <p className="muted">Highlight some text before clicking a formatting button. Use “Insert image” to upload a photo into your article.</p>

s=replace_once(s,'            {message && <p role="alert" className="error">{message}</p>}', '            {message && <p role="alert" className="error">{message}</p>}', 'message display') if False else s
s=replace_once(s,'           {message && <p role="alert" className="error">{message}</p>}\n           {preview ? (', '           {message && <p role="alert" className="error">{message}</p>}\n           <p className="draft-status" role="status">{draftStatus || "Changes are not published until you click Publish."} · Browser autosave is not an online backup.</p>\n           {preview ? (', 'editor status')
s=replace_once(s,"                 <button type=\"button\" className=\"secondary\" onClick={() => insertMarkdown('- ')}>+ List</button>", """                 <button type="button" className="secondary" onClick={() => insertMarkdown('- ')}>+ List</button>
                 <button type="button" className="secondary" onClick={() => applyFormat('*','*')}>+ Italic</button>
                 <button type="button" className="secondary" onClick={() => applyFormat('[','](https://example.com)','Link text')}>+ Link</button>
                 <button type="button" className="secondary" onClick={() => applyFormat('`','`','code')}>+ Code</button>
                 <button type="button" className="secondary" onClick={() => applyFormat('- [ ] ','','Task')}>+ Checklist</button>
                 <button type="button" className="secondary" onClick={() => applyFormat('| Column 1 | Column 2 |\\n| --- | --- |\\n| Value 1 | Value 2 |\\n','','')}>+ Table</button>""",'new format buttons')
s=replace_once(s,"                 <textarea className=\"body-editor\" value={form.content} onChange={(event) => field('content', event.target.value)} placeholder={'# Your first heading\\n\\nStart writing your story...'} rows={20} />", """                 <textarea ref={editorRef} className="body-editor" value={form.content} onChange={(event) => field('content', event.target.value)} placeholder={'# Your first heading\\n\\nStart writing your story...'} rows={20} />""", 'editor textarea')
s=replace_once(s,'               <p className="muted">Use “Insert image” to upload a photo into your article; move its Markdown line to the desired position.</p>', """               <p className="muted">Highlight some text before clicking a formatting button. Use “Insert image” to upload a photo into your article.</p>

               <label className="live-preview-switch">
                 <input type="checkbox" checked={livePreview} onChange={(event) => setLivePreview(event.target.checked)} />
                 Live formatted preview
               </label>
               {livePreview && <section className="studio-live-preview" aria-label="Live article preview">
                 <span className="eyebrow">LIVE PREVIEW</span>
                 <div className="prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{form.content || '*Start writing to preview your article.*'}</ReactMarkdown></div>
               </section>}""",'preview insertion')

backup=studio.with_name('studio.tsx.v63-backup')
shutil.copy2(studio,backup)
studio.write_text(s,encoding='utf-8')
addition='''
/* V6.3 EDITOR - safe Markdown formatting and live preview */
.draft-status{font-size:12px;color:var(--muted);padding:10px 0 14px}
.editor-help{display:flex;flex-wrap:wrap;gap:8px}
.editor-help button{font-size:12px}
.live-preview-switch{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--muted);letter-spacing:0;margin-top:28px}
.live-preview-switch input{width:18px;height:18px;margin:0}
.studio-live-preview{border:1px solid var(--line);border-radius:12px;padding:20px;margin:18px 0 35px;background:rgba(120,120,140,.05)}
.studio-live-preview .prose{max-width:none;margin:15px 0 5px;padding:0;background:transparent}
.studio-live-preview .prose h2{font-size:28px}
.studio-live-preview .prose img{max-width:100%}
.studio-live-preview .prose table{border-collapse:collapse;width:100%;display:block;overflow-x:auto}
.studio-live-preview .prose td,.studio-live-preview .prose th{border:1px solid var(--line);padding:8px 12px}
'''
shutil.copy2(css,css.with_name('globals.css.v63-backup'))
css.write_text(c.rstrip()+ '\n'+addition,encoding='utf-8')
print('Applied V6.3 editor enhancements successfully. Backups: studio.tsx.v63-backup and globals.css.v63-backup (do not commit backups).')
