"""ken's-world V6.1 content upgrade. Run in repository root on upgrade branch.
Safe: makes .v6-backup copies before changing files, exits if expected markers changed.
"""
from pathlib import Path
import sys
root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path.cwd()
files={p:root/p for p in ['app/admin/studio.tsx','lib/posts.ts','app/components/journal-search.tsx','app/globals.css']}
missing=[k for k,v in files.items() if not v.is_file()]
if missing:sys.exit('Missing files: '+', '.join(missing)+'\nRun from the local kens-world repository directory.')
text={k:v.read_text(encoding='utf-8') for k,v in files.items()}
if 'V6.1 CONTENT FILTERS' in text['app/globals.css']:
 sys.exit('Upgrade already applied; no changes made.')
def replace(path,old,new):
 count=text[path].count(old)
 if count!=1:sys.exit(f'Unexpected version of {path}; expected exactly one occurrence, found {count}. No files changed.')
 text[path]=text[path].replace(old,new,1)
p='app/admin/studio.tsx'
replace(p, "  category: string;\n  cover_url: string | null;\n  published: boolean;", "  category: string;\n  tags: string[];\n  featured: boolean;\n  cover_url: string | null;\n  published: boolean;")
replace(p, "  category: 'Ideas',\n  cover_url: '',", "  category: 'Ideas',\n  tags: '',\n  featured: false,\n  cover_url: '',")
replace(p, "            category: post.category,\n            cover_url: post.cover_url || '',", "            category: post.category,\n            tags: (post.tags ?? []).join(', '),\n            featured: Boolean(post.featured),\n            cover_url: post.cover_url || '',")
replace(p, "      ...form,\n      published: publish,", "      ...form,\n      tags: [...new Set(form.tags.split(',').map(tag => tag.trim()).filter(Boolean))].slice(0, 15),\n      featured: form.featured,\n      published: publish,")
replace(p, "<label>CATEGORY<input value={form.category} onChange={(event) => field('category', event.target.value)} /></label>", """<label>CATEGORY<input value={form.category} onChange={(event) => field('category', event.target.value)} placeholder="e.g. Technology" /></label>
              <label>TAGS (SEPARATE WITH COMMAS)<input value={form.tags} onChange={(event) => field('tags', event.target.value)} placeholder="e.g. Space, Rust, Research" /></label>
              <label style={{display:'flex', alignItems:'center', gap:12, fontSize:12, letterSpacing:0}}>
                <input type="checkbox" style={{width:18,height:18}} checked={form.featured} onChange={(event) => field('featured', event.target.checked)} />
                Feature this article prominently on the homepage
              </label>""")
replace(p,"<span className=\"eyebrow\">{post.published ? '● PUBLISHED' : '○ DRAFT'} · {post.category}</span>","<span className=\"eyebrow\">{post.published ? '● PUBLISHED' : '○ DRAFT'} · {post.category}{post.featured ? ' · ★ FEATURED' : ''}</span>")
text['lib/posts.ts']="""import { serverDb } from './supabase';
export type Post = {
  id: string; title: string; slug: string; excerpt: string; content: string;
  cover_url: string | null; category: string; tags: string[]; featured: boolean;
  published: boolean; created_at: string; updated_at: string;
};
export async function getPosts() {
  const db = await serverDb();
  const { data } = await db.from('posts').select('*').eq('published', true)
    .order('created_at', { ascending: false });
  return (data ?? []) as Post[];
}
"""
text['app/components/journal-search.tsx']="""'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { Post } from '@/lib/posts';

type Props = { posts: Post[] };
export default function JournalSearch({ posts }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [tag, setTag] = useState('All');
  const categories = useMemo(() => ['All', ...Array.from(new Set(posts.map(p => p.category || 'Ideas'))).sort()], [posts]);
  const tags = useMemo(() => ['All', ...Array.from(new Set(posts.flatMap(p => p.tags ?? []))).sort()], [posts]);
  const terms = useMemo(() => query.toLocaleLowerCase().trim().split(/\\s+/).filter(Boolean), [query]);
  const matches = useMemo(() => posts.filter(post => {
    if (category !== 'All' && (post.category || 'Ideas') !== category) return false;
    if (tag !== 'All' && !(post.tags ?? []).includes(tag)) return false;
    const content = [post.title,post.excerpt,post.category,post.content,...(post.tags ?? [])]
      .filter(Boolean).join(' ').toLocaleLowerCase();
    return terms.every(term => content.includes(term));
  }).sort((a,b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
     new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),[posts,category,tag,terms]);
  const filtering = Boolean(terms.length || category !== 'All' || tag !== 'All');
  return <>
    <div className="journal-search">
      <label htmlFor="journal-keyword" className="journal-search-label">SEARCH THE JOURNAL</label>
      <div className="journal-search-controls">
        <input id="journal-keyword" type="search" placeholder="Search titles, tags, or article text…"
          value={query} onChange={event=>setQuery(event.target.value)} autoComplete="off" />
        {filtering && <button type="button" className="secondary journal-search-clear"
          onClick={()=>{setQuery('');setCategory('All');setTag('All');}}>Clear</button>}
      </div>
      <div className="journal-filters">
        <label htmlFor="journal-category">CATEGORY
          <select id="journal-category" value={category} onChange={event=>setCategory(event.target.value)}>
            {categories.map(c=><option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}
          </select>
        </label>
        <label htmlFor="journal-tag">TAG
          <select id="journal-tag" value={tag} onChange={event=>setTag(event.target.value)}>
            {tags.map(t=><option key={t} value={t}>{t === 'All' ? 'All tags' : t}</option>)}
          </select>
        </label>
      </div>
      <p className="muted journal-search-result" role="status" aria-live="polite">
        {matches.length} {matches.length === 1 ? 'article' : 'articles'} {filtering ? 'matching your filters' : 'published'}
      </p>
    </div>
    {matches.length ? <div className="posts">
      {matches.map((post,index)=><Link
        className={`post ${!filtering && (post.featured || (!posts.some(p=>p.featured) && index===0)) ? 'featured' : ''}`}
        href={`/blog/${post.slug}`} key={post.id}>
        <div className="post-image">{post.cover_url ? <img src={post.cover_url} alt="" loading="lazy" /> :
          <div className="placeholder">KEN'S-WORLD <span>✳</span></div>}</div>
        <div className="post-meta"><span>{post.category || 'ESSAY'} {post.featured ? '· ★ FEATURED' : ''}</span>
          <span>{new Date(post.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</span></div>
        <h3>{post.title}</h3><p>{post.excerpt}</p>
        {(post.tags ?? []).length>0 && <div className="journal-tag-list">
          {post.tags.map(t=><span key={t}>#{t}</span>)}
        </div>}
        <span className="read">READ ARTICLE ↗</span>
      </Link>)}
    </div> : <div className="empty" role="status"><span className="eyebrow">NO MATCHES</span>
      <h3>No stories found.</h3><p>Try another search, category, or tag.</p>
      <button type="button" className="secondary" onClick={()=>{setQuery('');setCategory('All');setTag('All');}}>Show all articles</button>
    </div>}
  </>;
}
"""
text['app/globals.css'] += """
/* V6.1 CONTENT FILTERS */
.journal-filters{display:flex;gap:15px;flex-wrap:wrap;margin-top:18px}
.journal-filters label{min-width:175px;margin:0;color:var(--muted);font-size:11px}
.journal-filters select{display:block;width:100%;margin-top:8px;padding:11px 12px;border:1px solid var(--line);border-radius:8px;background:#171b25;color:var(--ink);font:inherit;font-size:13px}
.journal-tag-list{display:flex;flex-wrap:wrap;gap:8px;margin-top:15px}
.journal-tag-list span{padding:5px 9px;border:1px solid var(--line);border-radius:12px;font-size:11px;color:var(--muted)}
@media(max-width:700px){.journal-filters label{flex:1;min-width:125px}}
"""
# All validations completed; back up and write.
for name,path in files.items():
 backup=path.with_name(path.name+'.v6-backup')
 if not backup.exists():backup.write_bytes(path.read_bytes())
 path.write_text(text[name],encoding='utf-8')
print('SUCCESS: Updated 4 files. Backups saved as *.v6-backup alongside originals.')
print('Review changes in GitHub Desktop, then commit on upgrade-v-6 (not main).')
