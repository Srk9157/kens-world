import { serverDb } from './supabase';
export type Post = {
  id: string; title: string; slug: string; excerpt: string; content: string;
  cover_url: string | null; category: string; tags: string[]; featured: boolean;
  published: boolean; scheduled_at: string | null; created_at: string; updated_at: string;
};
export async function getPosts() {
  const db = await serverDb();
  const { data } = await db.from('posts').select('*').eq('published', true)
    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`)
    .order('created_at', { ascending: false }); // V6.3 PART 2
  return (data ?? []) as Post[];
}
