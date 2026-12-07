import { notFound } from 'next/navigation';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Metadata } from 'next';
import { serverDb } from '@/lib/supabase';
import styles from '../projects.module.css';

type Props = { params: Promise<{ slug: string }> };
async function loadProject(slug: string) {
  const db = await serverDb();
  const { data } = await db.from('projects').select('*')
    .eq('slug', slug).eq('published', true).maybeSingle();
  return data;
}
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug} = await params;
  const item = await loadProject(slug);
  if (!item) return { title: 'Project not found', robots: { index: false } };
  const url = `https://kens-world.sitey.my/projects/${encodeURIComponent(slug)}`;
  return { title: item.title, description: item.summary,
    alternates: {canonical: url},
    openGraph: {title: item.title, description: item.summary, url, type: 'website',
      ...(item.cover_url ? {images: [{url: item.cover_url}]} : {})},
    twitter: {card: 'summary_large_image',
      ...(item.cover_url ? {images: [item.cover_url]} : {})}
  };
}
export default async function ProjectDetails({params}: Props) {
  const {slug} = await params;
  const project = await loadProject(slug);
  if (!project) notFound();
  const allowed = (url: string | null) => {
    try { const u = new URL(url ?? ''); return u.protocol === 'https:' ? u.href : null; }
    catch { return null; }
  };
  const repository = allowed(project.repository_url);
  const demo = allowed(project.demo_url);
  return <main className={styles.detail}>
    <Link href="/projects">← ALL PROJECTS</Link>
    <h1>{project.title}</h1><p className={styles.subtitle}>{project.summary}</p>
    {project.cover_url && <img className={styles.cover} src={project.cover_url} alt={`Cover for ${project.title}`} />}
    <div className={styles.tags}>{(project.technologies ?? []).map((tech: string) => <span key={tech}>{tech}</span>)}</div>
    <div className={styles.links}>{repository && <a href={repository} target="_blank" rel="noopener noreferrer">GitHub / Source ↗</a>}
      {demo && <a href={demo} target="_blank" rel="noopener noreferrer">Live Demo ↗</a>}</div>
    <article className={styles.prose}><ReactMarkdown remarkPlugins={[remarkGfm]}>{project.description}</ReactMarkdown></article>
  </main>;
}
