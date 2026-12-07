import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/auth';
import styles from './dashboard.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: "Dashboard | ken's-world", robots: { index: false, follow: false } };

type BlogPost = {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  scheduled_at: string | null;
  updated_at: string;
};

type CountResult = { count: number | null; error: { message: string } | null };

function displayCount(result: CountResult) {
  return result.error ? '—' : (result.count ?? 0).toLocaleString('en-IN');
}

function getStatus(post: BlogPost, currentTime: number) {
  if (!post.published) return 'Draft';
  if (post.scheduled_at && new Date(post.scheduled_at).getTime() > currentTime) return 'Scheduled';
  return 'Published';
}

function dateLabel(date: string) {
  return new Date(date).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export default async function AdminDashboard() {
  // Check the user's Supabase session and ADMIN_EMAIL before any privileged query.
  const { db } = await requireAdmin();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return <main className={styles.main}>
      <Link href="/admin">← Writing Studio</Link>
      <h1>Dashboard unavailable</h1>
      <p>The server-side Supabase configuration is incomplete. No data has been changed.</p>
    </main>;
  }

  // Only this server component uses the service key. No secret or raw IP hashes
  // are included in props or the rendered response.
  const privilegedDb = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const now = new Date();
  const iso = now.toISOString();

  const [posts, total, published, scheduled, drafts, likes, approved, pending, unread] =
    await Promise.all([
      db.from('posts')
        .select('id,title,slug,published,scheduled_at,updated_at')
        .order('updated_at', { ascending: false }).limit(10),
      db.from('posts').select('id', { head: true, count: 'exact' }),
      db.from('posts').select('id', { head: true, count: 'exact' })
        .eq('published', true).or(`scheduled_at.is.null,scheduled_at.lte.${iso}`),
      db.from('posts').select('id', { head: true, count: 'exact' })
        .eq('published', true).gt('scheduled_at', iso),
      db.from('posts').select('id', { head: true, count: 'exact' })
        .eq('published', false),
      privilegedDb.from('post_reactions').select('post_id', { head: true, count: 'exact' }),
      db.from('post_comments').select('id', { head: true, count: 'exact' })
        .eq('approved', true),
      db.from('post_comments').select('id', { head: true, count: 'exact' })
        .eq('approved', false),
      db.from('contact_messages').select('id', { head: true, count: 'exact' })
        .eq('is_read', false),
    ]);

  const recent = (posts.data ?? []) as BlogPost[];
  const engagement = await Promise.all(recent.map(async (post) => {
    const [reactionResult, commentResult] = await Promise.all([
      privilegedDb.from('post_reactions').select('post_id', { head: true, count: 'exact' }).eq('post_id', post.id),
      db.from('post_comments').select('id', { head: true, count: 'exact' })
        .eq('post_id', post.id).eq('approved', true),
    ]);
    return {
      post,
      likes: displayCount(reactionResult),
      comments: displayCount(commentResult),
    };
  }));

  const failed = [posts.error, total.error, published.error, scheduled.error, drafts.error,
    likes.error, approved.error, pending.error, unread.error].some(Boolean);
  const metrics = [
    { title: 'All articles', value: displayCount(total), href: '/admin' },
    { title: 'Published', value: displayCount(published), href: '/admin' },
    { title: 'Scheduled', value: displayCount(scheduled), href: '/admin' },
    { title: 'Drafts', value: displayCount(drafts), href: '/admin' },
    { title: 'Article likes', value: displayCount(likes), href: '/admin/dashboard' },
    { title: 'Approved comments', value: displayCount(approved), href: '/admin/comments' },
    { title: 'Pending comments', value: displayCount(pending), href: '/admin/comments' },
    { title: 'Unread messages', value: displayCount(unread), href: '/admin/messages' },
  ];

  return (
    <main className={styles.main}>
      <div className={styles.top}>
        <div>
          <p className={styles.eyebrow}>KEN'S-WORLD / PRIVATE WORKSPACE</p>
          <h1>Site dashboard<span className={styles.accent}>.</span></h1>
          <p className={styles.subtitle}>Live content and engagement totals from your website.</p>
        </div>
        <div className={styles.quick}>
          <Link href="/admin">Writing Studio ↗</Link>
          <Link href="/admin/comments">Moderation ↗</Link>
          <Link href="/admin/messages">Inbox ↗</Link>

          <Link href="/admin/insights">Engagement Insights ↗</Link>
          <Link href="/admin/traffic">Visitor Analytics ↗</Link>

        </div>
      </div>

      {failed && <p role="alert" className={styles.alert}>Some data could not be loaded. A dash (—) means unavailable, not zero.</p>}
      <section aria-label="Website statistics" className={styles.grid}>
        {metrics.map((metric) => (
          <Link key={metric.title} href={metric.href} className={styles.metric}>
            <span>{metric.title}</span>
            <strong>{metric.value}</strong>
            <small>Explore ↗</small>
          </Link>
        ))}
      </section>

      <section className={styles.panel} aria-labelledby="recent-articles-heading">
        <div className={styles.panelTop}>
          <div>
            <h2 id="recent-articles-heading">Recent articles</h2>
            <p>Up to 10 recently edited posts, including unpublished drafts.</p>
          </div>
          <Link href="/admin">Manage articles ↗</Link>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Article</th><th>Status</th><th>Likes</th><th>Comments</th><th>Last edited</th></tr></thead>
            <tbody>
              {engagement.map(({post, likes: nLikes, comments: nComments}) => (
                <tr key={post.id}>
                  <td><span className={styles.articleTitle}>{post.title}</span><small>/blog/{post.slug}</small></td>
                  <td>{getStatus(post, now.getTime())}</td>
                  <td>{nLikes}</td><td>{nComments}</td><td>{dateLabel(post.updated_at)}</td>
                </tr>
              ))}
              {!posts.error && engagement.length === 0 && <tr><td colSpan={5}>No articles yet.</td></tr>}
              {posts.error && <tr><td colSpan={5}>Could not load recent articles.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="traffic-heading">
        <div className={styles.panelTop}>
          <div>
            <h2 id="traffic-heading">Visitors and traffic</h2>
            <p>Vercel Web Analytics is the source for page views, unique visitors and referrers.</p>
          </div>
          <a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer">Open Vercel Analytics ↗</a>
        </div>
        <p className={styles.hint}>Select the ken's-world project in Vercel, then open Analytics. Traffic figures are not the same as likes or comments.</p>
      </section>
    </main>
  );
}
