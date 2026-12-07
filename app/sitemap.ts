
import type { MetadataRoute } from 'next';
import { serverDb } from '@/lib/supabase';

const baseUrl = 'https://kens-world.sitey.my';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = await serverDb();

  const { data: posts, error } = await db
    .from('posts')
    .select('slug, updated_at')
    .eq('published', true)
    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`); // V6.3 PART 2

  if (error) {
    throw new Error('Unable to generate blog sitemap');
  }

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    ...(posts ?? []).map((post) => ({
      url: `${baseUrl}/blog/${encodeURIComponent(post.slug)}`,
      lastModified: new Date(post.updated_at),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
  ];
}
