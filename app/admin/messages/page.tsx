import { requireAdmin } from '@/lib/auth';
import Inbox from './inbox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Contact Inbox' };

export default async function InboxPage() {
  const { db } = await requireAdmin();
  const { data, error } = await db.from('contact_messages')
    .select('id,name,email,subject,message,created_at,is_read')
    .order('created_at', { ascending: false }).limit(100);
  return <Inbox initial={data ?? []} initialError={error?.message ?? ''} />;
}
