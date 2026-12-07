import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

export const runtime = 'nodejs';

function response(message: string, status: number, ok = false) {
  return NextResponse.json({ ok, message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

function validText(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}

export async function POST(request: NextRequest) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const hashSalt = process.env.CONTACT_HASH_SALT;
  if (!siteKey || !secret || !supabaseUrl || !serviceKey || !hashSalt) {
    return response('Contact is temporarily unavailable.', 503);
  }
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 14000) return response('Message is too large.', 413);

  let form: FormData;
  try { form = await request.formData(); } catch { return response('Invalid form submission.', 400); }
  const name = form.get('name');
  const email = form.get('email');
  const subject = form.get('subject');
  const message = form.get('message');
  const honeypot = form.get('website');
  const token = form.get('cf-turnstile-response');

  // Bots may fill the honeypot; do not store those messages.
  if (typeof honeypot === 'string' && honeypot.trim()) return response('Thank you for your message.', 200, true);
  if (!validText(name, 2, 80) || !validText(email, 3, 254) || !validText(subject, 3, 140) || !validText(message, 10, 5000)) {
    return response('Please complete all fields using the allowed lengths.', 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return response('Enter a valid email address.', 400);
  if (typeof token !== 'string' || !token) return response('Please complete the security check.', 400);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

  let verified: { success?: boolean; hostname?: string };
  try {
    const challenge = new URLSearchParams({ secret, response: token });
    const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: challenge, cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) return response('Security verification is temporarily unavailable.', 503);
    verified = (await result.json()) as { success?: boolean; hostname?: string };
  } catch { return response('Security verification could not be completed.', 503); }
  // Accept the live domain or the exact hostname of this deployment while testing previews.
  const requestHost = request.nextUrl.hostname;
  if (!verified.success || (verified.hostname !== requestHost && verified.hostname !== 'kens-world.sitey.my')) {
    return response('Security check failed. Please try again.', 403);
  }

  const fingerprint = (value: string) => createHash('sha256').update(hashSalt + ':' + value).digest('hex');
  const db = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await db.rpc('store_contact_message', {
    p_name: name.trim(),
    p_email: email.trim().toLowerCase(),
    p_subject: subject.trim(),
    p_message: message.trim(),
    p_ip_key: 'ip:' + fingerprint(ip),
    p_email_key: 'email:' + fingerprint(email.trim().toLowerCase()),
  });
  if (error) {
    console.error('Contact storage failed:', error.code);
    return response('Unable to save your message right now.', 503);
  }
  if (!data) return response('Too many messages. Please try again later.', 429);
  return response('Your message was sent successfully.', 200, true);
}
