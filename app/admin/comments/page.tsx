import { requireAdmin } from '@/lib/auth';
import Moderation from './moderation';
export const dynamic='force-dynamic';
export const metadata={title:'Comment moderation'};
export default async function CommentAdmin() {
 const {db}=await requireAdmin();
 const {data,error}=await db.from('post_comments')
 .select('id,post_id,author_name,body,approved,created_at')
 .order('created_at',{ascending:false}).limit(200);
 return <Moderation initial={data??[]} errorMessage={error?.message??''}/>;
}
