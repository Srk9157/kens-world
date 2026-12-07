import Link from 'next/link';
import { serverDb } from '@/lib/supabase';
import styles from './projects.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Projects',
  description: "Explore software, research and creative projects from ken's-world.",
  alternates: { canonical: 'https://kens-world.sitey.my/projects' },
};

export default async function ProjectsPage() {
  const db = await serverDb();
  const { data: projects, error } = await db.from('projects')
    .select('id,title,slug,summary,cover_url,technologies,featured')
    .eq('published', true).order('featured', { ascending: false })
    .order('sort_order', { ascending: true }).order('created_at', { ascending: false });
  return <main className={styles.page}>
    <p className={styles.eyebrow}>KEN'S-WORLD / PORTFOLIO</p>
    <h1>Projects<span className={styles.accent}>.</span></h1>
    <p className={styles.subtitle}>Things I've built, explored and learned along the way.</p>
    {error ? <p role="alert">Unable to load projects. Check the V6 migration.</p> : null}
    {!error && !projects?.length ? <p>Projects are coming soon.</p> : null}
    <div className={styles.grid}>{(projects ?? []).map(project =>
      <Link key={project.id} href={`/projects/${project.slug}`} className={styles.card}>
        {project.cover_url ? <img src={project.cover_url} alt={`Cover for ${project.title}`} /> : <div className={styles.placeholder}>KEN'S-WORLD ✳</div>}
        <div className={styles.content}>
          {project.featured && <span className={styles.eyebrow}>FEATURED PROJECT</span>}
          <h2>{project.title}</h2><p>{project.summary}</p>
          <div className={styles.tags}>{(project.technologies ?? []).map((tech: string) => <span key={tech}>{tech}</span>)}</div>
          <span className={styles.read}>VIEW PROJECT ↗</span>
        </div>
      </Link>)}</div>
  </main>;
}
