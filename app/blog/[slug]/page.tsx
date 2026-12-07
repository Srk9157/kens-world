import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { serverDb } from '@/lib/supabase';
import BlogDiscussion from '@/app/components/blog-discussion'; // V6.4 DISCUSSIONS

export const dynamic = 'force-dynamic';

const siteUrl = 'https://kens-world.sitey.my';

type ArticleProps = { params: Promise<{ slug: string }> };

async function getArticle(slug: string) {
  const db = await serverDb();
  const { data } = await db
    .from('posts')
    .select('*')
    .eq('slug', slug)
    .eq('published', true)
    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`) // V6.3 PART 2
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: ArticleProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getArticle(slug);

  if (!post) {
    return { title: 'Article not found', robots: { index: false, follow: false } };
  }

  const url = `${siteUrl}/blog/${encodeURIComponent(slug)}`;
  const description = post.excerpt?.trim() || `Read ${post.title} on ken's-world.`;
  const image = post.cover_url || `${siteUrl}/opengraph-image`;

  return {
    title: post.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      url,
      siteName: "ken's-world",
      title: post.title,
      description,
      publishedTime: post.created_at,
      modifiedTime: post.updated_at,
      images: [{ url: image, alt: `Cover image for ${post.title}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description,
      images: [image],
    },
    robots: { index: true, follow: true, 'max-image-preview': 'large' },
  };
}

export default async function Article({ params }: ArticleProps) {
  const { slug } = await params;
  const post = await getArticle(slug);
  if (!post) notFound();

  return (
    <main className="article">
      <Link href="/" className="back">← ALL ARTICLES</Link>
      <div className="article-head">
        <span className="eyebrow">
          {post.category || 'ESSAY'} / {new Date(post.created_at).toLocaleDateString('en-US', { dateStyle: 'long' })}
        </span>
        <h1>{post.title}</h1>
        <p>{post.excerpt}</p>
      </div>
      {post.cover_url && <img className="article-cover" src={post.cover_url} alt={`Cover image for ${post.title}`} />}
      <div className="prose">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
      </div>
      <BlogDiscussion postId={post.id} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''} />
      <div className="article-end">
        <span>✳</span>
        <p>Thanks for reading.</p>
        <Link href="/">← Back to the journal</Link>
      </div>
    </main>
  );
}
