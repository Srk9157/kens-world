import { requireAdmin } from '@/lib/auth';
import ProjectsEditor from './projects-editor';
export const dynamic = 'force-dynamic';
export default async function AdminProjects() {
  const {db} = await requireAdmin();
  const {data, error} = await db.from('projects').select('*')
    .order('updated_at', {ascending: false});
  return <ProjectsEditor initial={data ?? []} initialError={error?.message ?? ''}/>;
}
