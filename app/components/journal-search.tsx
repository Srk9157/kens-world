'use client';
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
  const terms = useMemo(() => query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean), [query]);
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
