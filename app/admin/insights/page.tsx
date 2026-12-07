import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/auth';
import styles from './insights.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: "Insights | ken's-world", robots: { index: false, follow: false } };

type Article = { id: string; title: string; slug: string; published: boolean; scheduled_at: string | null };
type Activity = { post_id: string; created_at: string };
type Comment = Activity & { approved: boolean };
type RangeOption = 7 | 30 | 90;
const MAX_ROWS = 1000;

function istDate(value: string | Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(value));
}
function labelDate(key: string) {
  return new Date(`${key}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata',
  });
}
function safeCount(value: number | null, error: unknown) {
  return error ? 'Unavailable' : (value ?? 0).toLocaleString('en-IN');
}

export default async function Insights({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { db } = await requireAdmin();
  const selected = (await searchParams).days;
  const days: RangeOption = selected === '7' ? 7 : selected === '90' ? 90 : 30;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return <main className={styles.main}><Link href="/admin/dashboard">← Dashboard</Link><h1>Insights unavailable</h1><p>The server-side data configuration is incomplete.</p></main>;
  }

  // Use a server-only credential only after requireAdmin validates the session.
  const service = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const now = new Date();
  const since = new Date(now.getTime() - days * 86_400_000);
  const sinceIso = since.toISOString();
  const [articlesResult, reactionResult, commentResult, reactionTotal, approvedTotal, pendingTotal] = await Promise.all([
    db.from('posts').select('id,title,slug,published,scheduled_at').order('updated_at', { ascending: false }).limit(500),
    service.from('post_reactions').select('post_id,created_at').gte('created_at', sinceIso).order('created_at', { ascending: false }).range(0, MAX_ROWS - 1),
    db.from('post_comments').select('post_id,created_at,approved').gte('created_at', sinceIso).order('created_at', { ascending: false }).range(0, MAX_ROWS - 1),
    service.from('post_reactions').select('post_id', { head: true, count: 'exact' }).gte('created_at', sinceIso),
    db.from('post_comments').select('id', { head: true, count: 'exact' }).gte('created_at', sinceIso).eq('approved', true),
    db.from('post_comments').select('id', { head: true, count: 'exact' }).gte('created_at', sinceIso).eq('approved', false),
  ]);
  const articles = (articlesResult.data ?? []) as Article[];
  const reactions = (reactionResult.data ?? []) as Activity[];
  const comments = (commentResult.data ?? []) as Comment[];
  const failed = Boolean(articlesResult.error || reactionResult.error || commentResult.error || reactionTotal.error || approvedTotal.error || pendingTotal.error);
  const truncated = reactions.length >= MAX_ROWS || comments.length >= MAX_ROWS || articles.length >= 500;

  const series = new Map<string, { key: string; likes: number; comments: number }>();
  // Build the calendar in IST, including empty days (and today).
  for (let offset = days - 1; offset >= 0; offset--) {
    const at = new Date(now.getTime() - offset * 86_400_000);
    const key = istDate(at);
    if (!series.has(key)) series.set(key, { key, likes: 0, comments: 0 });
  }
  const perPost = new Map<string, { likes: number; comments: number }>();
  for (const reaction of reactions) {
    const day = series.get(istDate(reaction.created_at));
    if (day) day.likes++;
    const stat = perPost.get(reaction.post_id) ?? { likes: 0, comments: 0 };
    stat.likes++;
    perPost.set(reaction.post_id, stat);
  }
  for (const comment of comments) {
    if (!comment.approved) continue;
    const day = series.get(istDate(comment.created_at));
    if (day) day.comments++;
    const stat = perPost.get(comment.post_id) ?? { likes: 0, comments: 0 };
    stat.comments++;
    perPost.set(comment.post_id, stat);
  }
  const timeline = [...series.values()];
  const maxActivity = Math.max(1, ...timeline.map(item => item.likes + item.comments));
  const ranking = articles.map(post => ({ post, ...(perPost.get(post.id) ?? { likes: 0, comments: 0 }) }))
    .sort((a, b) => (b.likes + b.comments) - (a.likes + a.comments))
    .slice(0, 8);
  const totalEngagement = (reactionTotal.count ?? 0) + (approvedTotal.count ?? 0);
  const articleById = new Map(articles.map(article => [article.id, article]));
  const unknownPostCount = [...perPost.keys()].filter(id => !articleById.has(id)).length;

  return <main className={styles.main}>
    <div className={styles.header}>
      <div><Link href="/admin/dashboard" className={styles.back}>← Site dashboard</Link><p className={styles.eyebrow}>KEN'S-WORLD / PRIVATE ANALYTICS</p><h1>Engagement insights<span className={styles.accent}>.</span></h1><p className={styles.description}>Real likes and comments recorded by your website. No estimated visitor counts.</p></div>
      <nav aria-label="Analytics date range" className={styles.filters}>
        {([7, 30, 90] as const).map(n => <Link key={n} href={`/admin/insights?days=${n}`} aria-current={days === n ? 'page' : undefined}>Last {n} days</Link>)}
      </nav>
    </div>

    {failed && <p role="alert" className={styles.notice}>Some queries failed. Unavailable metrics are not zero; check Supabase permissions.</p>}
    {truncated && <p role="status" className={styles.notice}>Detailed chart and ranking data are limited to the newest {MAX_ROWS.toLocaleString('en-IN')} records per event type (and 500 articles). Summary totals below remain exact where available.</p>}

    <section className={styles.cards} aria-label="Engagement totals">
      <div><span>Likes · {days} days</span><strong>{safeCount(reactionTotal.count, reactionTotal.error)}</strong></div>
      <div><span>Approved comments</span><strong>{safeCount(approvedTotal.count, approvedTotal.error)}</strong></div>
      <div><span>Pending comments</span><strong>{safeCount(pendingTotal.count, pendingTotal.error)}</strong></div>
      <div><span>Engagement actions</span><strong>{reactionTotal.error || approvedTotal.error ? 'Unavailable' : totalEngagement.toLocaleString('en-IN')}</strong></div>
    </section>

    <section className={styles.panel} aria-labelledby="trend-heading">
      <div className={styles.panelHead}><div><h2 id="trend-heading">Daily engagement</h2><p>Likes and approved comments by day, displayed in IST.</p></div><span className={styles.legend}><i /> Likes <i /> Comments</span></div>
      <div className={styles.chart} role="img" aria-label={`${days}-day bar chart of likes and approved comments. Full values are in the daily table below.`}>
        {timeline.map(({ key, likes, comments }) => <div className={styles.day} key={key} title={`${labelDate(key)}: ${likes} likes, ${comments} comments`}>
          <div className={styles.bars}><div className={styles.likeBar} style={{ height: `${(likes / maxActivity) * 100}%` }} /><div className={styles.commentBar} style={{ height: `${(comments / maxActivity) * 100}%` }} /></div>
          {(days <= 7 || timeline.findIndex(item => item.key === key) % Math.ceil(days / 9) === 0) && <span>{labelDate(key)}</span>}
        </div>)}
      </div>
      <details className={styles.details}><summary>View exact daily numbers</summary><div className={styles.scroll}><table><thead><tr><th>Day (IST)</th><th>Likes</th><th>Approved comments</th></tr></thead><tbody>{timeline.map(d => <tr key={d.key}><td>{d.key}</td><td>{d.likes}</td><td>{d.comments}</td></tr>)}</tbody></table></div></details>
    </section>

    <section className={styles.panel} aria-labelledby="popular-heading">
      <div className={styles.panelHead}><div><h2 id="popular-heading">Most engaged articles</h2><p>Ranked by likes plus approved comments during the selected period. Not page views.</p></div><Link href="/admin">Manage posts ↗</Link></div>
      <div className={styles.scroll}><table><thead><tr><th>Article</th><th>Likes</th><th>Approved comments</th><th>Total</th></tr></thead><tbody>
        {ranking.map(({ post, likes, comments }) => <tr key={post.id}><td><span className={styles.articleName}>{post.title}</span><small>{post.published && (!post.scheduled_at || new Date(post.scheduled_at).getTime() <= now.getTime()) ? 'Published' : 'Not public'} · /blog/{post.slug}</small></td><td>{likes}</td><td>{comments}</td><td><strong>{likes + comments}</strong></td></tr>)}
        {ranking.length === 0 && <tr><td colSpan={4}>No articles found.</td></tr>}
      </tbody></table></div>
      {unknownPostCount > 0 && <p className={styles.note}>Some engagement belongs to articles outside the displayed list.</p>}
    </section>

    <section className={styles.panel} aria-labelledby="traffic-heading"><div className={styles.panelHead}><div><h2 id="traffic-heading">Visitor analytics</h2><p>Page views, unique visitors, top pages and referrers are tracked separately by Vercel Web Analytics.</p></div><a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer">View Vercel Analytics ↗</a></div><p className={styles.note}>Open your ken's-world Vercel project and choose Analytics. This dashboard does not claim those visitor figures are available without connecting the Vercel Analytics API.</p></section>
  </main>;
}
