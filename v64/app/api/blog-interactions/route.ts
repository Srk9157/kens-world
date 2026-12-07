import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(message: string, status = 200, extra: Record<string, unknown> = {}) {
 return NextResponse.json({ message, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}
function db() {
 const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
 if (!url || !key) return null;
 return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function fingerprint(request: NextRequest) {
 const salt = process.env.CONTACT_HASH_SALT;
 if (!salt) return null;
 const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
 return createHash('sha256').update(`${salt}:comment-reaction:${ip}`).digest('hex');
}
async function validPost(client: NonNullable<ReturnType<typeof db>>, postId: string) {
 const { data, error } = await client.from('posts').select('id,published,scheduled_at').eq('id', postId).maybeSingle();
 if (error || !data) return false;
 return data.published && (!data.scheduled_at || new Date(data.scheduled_at).getTime() <= Date.now());
}
export async function GET(request: NextRequest) {
 const postId = request.nextUrl.searchParams.get('post_id') || '';
 if (!uuid.test(postId)) return reply('Invalid article.',400);
 const client = db();
 if (!client) return reply('Comments are unavailable.',503);
 if (!(await validPost(client,postId))) return reply('Article not found.',404);
 const [{ data: comments,error },{ count,error: countError }] = await Promise.all([
   client.from('post_comments').select('id,author_name,body,created_at').eq('post_id',postId).eq('approved',true).order('created_at',{ascending:false}).limit(100),
   client.from('post_reactions').select('post_id',{count:'exact',head:true}).eq('post_id',postId),
 ]);
 if (error || countError) return reply('Unable to load discussions.',503);
 return reply('OK',200,{ comments:comments ?? [], likes:count ?? 0 });
}
export async function POST(request: NextRequest) {
 const client = db();
 const ipHash = fingerprint(request);
 if (!client || !ipHash) return reply('Interactions are unavailable.',503);
 if (Number(request.headers.get('content-length') || 0) > 7000) return reply('Submission too large.',413);
 let form: FormData;
 try { form = await request.formData(); } catch { return reply('Invalid form data.',400); }
 const postId = String(form.get('post_id') || '');
 const action = String(form.get('action') || '');
 if (!uuid.test(postId) || !['comment','like'].includes(action)) return reply('Invalid request.',400);
 if (!(await validPost(client,postId))) return reply('Article not found.',404);
 if (action === 'like') {
   const { data,error } = await client.rpc('react_to_blog_post',{p_post_id:postId,p_ip_fingerprint:ipHash});
   if (error) return reply('Unable to save reaction.',503);
   return reply(data ? 'Reaction saved.' : 'Already reacted.',200,{ok:true,added:Boolean(data)});
 }
 const name = String(form.get('name') || '').trim();
 const body = String(form.get('body') || '').trim();
 const trap = String(form.get('website') || '').trim();
 if (trap) return reply('Submitted for review.',200,{ok:true});
 if (name.length < 2 || name.length > 60 || body.length < 5 || body.length > 1200) return reply('Check your name and comment length.',400);
 const secret = process.env.TURNSTILE_SECRET_KEY;
 const token = String(form.get('cf-turnstile-response') || '');
 if (!secret || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) return reply('Security check unavailable.',503);
 if (!token) return reply('Complete the security challenge.',400);
 let verification: { success?: boolean; hostname?: string };
 try {
   const verified = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
     method:'POST', body:new URLSearchParams({secret,response:token}), cache:'no-store', signal:AbortSignal.timeout(8000),
   });
   if (!verified.ok) return reply('Security service unavailable.',503);
   verification = await verified.json();
 } catch { return reply('Security service unavailable.',503); }
 const hostname = request.nextUrl.hostname;
 if (!verification.success || (verification.hostname !== hostname && verification.hostname !== 'kens-world.sitey.my')) {
   return reply('Security check failed. Please try again.',403);
 }
 const { data,error } = await client.rpc('submit_blog_comment',{
   p_post_id:postId,p_name:name,p_body:body,p_ip_fingerprint:ipHash,
 });
 if (error) return reply('Unable to submit comment.',503);
 if (!data) return reply('Comment limit reached. Try again later.',429);
 return reply('Your comment is awaiting approval.',200,{ok:true});
}
