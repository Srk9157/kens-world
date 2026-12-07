'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { browserDb } from '@/lib/supabase-browser';
import styles from './projects-editor.module.css';

type Project = {id:string;title:string;slug:string;summary:string;description:string;
 cover_url:string|null;repository_url:string|null;demo_url:string|null;technologies:string[];
 featured:boolean;published:boolean;sort_order:number};
type Form = Omit<Project,'id'>;
const empty: Form={title:'',slug:'',summary:'',description:'',cover_url:'',repository_url:'',demo_url:'',technologies:[],featured:false,published:false,sort_order:0};
export default function ProjectsEditor({initial,initialError}:{initial:Project[];initialError:string}) {
 const db=browserDb(); const router=useRouter();
 const [projects,setProjects]=useState(initial);
 const [editId,setEditId]=useState<string|null>(null);
 const [form,setForm]=useState<Form>({...empty});
 const [techInput,setTechInput]=useState('');
 const [message,setMessage]=useState(initialError);
 const [busy,setBusy]=useState(false);
 function edit(item?:Project) {
   setEditId(item?.id ?? 'new');
   setForm(item?{title:item.title,slug:item.slug,summary:item.summary,description:item.description,
     cover_url:item.cover_url,repository_url:item.repository_url,demo_url:item.demo_url,
     technologies:item.technologies ?? [],featured:item.featured,published:item.published,sort_order:item.sort_order}: {...empty});
   setTechInput((item?.technologies ?? []).join(', '));setMessage('');
 }
 function field<K extends keyof Form>(key:K,value:Form[K]) {setForm(old=>({...old,[key]:value}));}
 async function save(publish:boolean) {
   setMessage('');
   if(!form.title.trim() || !form.slug.trim()) {setMessage('Title and URL slug are required.');return;}
   if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) {setMessage('Slug must contain only lowercase letters, numbers and hyphens.');return;}
   for(const url of [form.repository_url,form.demo_url]) {
     if(url?.trim()) {try{if(new URL(url).protocol!=='https:')throw Error();}catch{setMessage('Project links must be full HTTPS URLs.');return;}}
   }
   setBusy(true);
   const payload={...form,title:form.title.trim(),slug:form.slug.trim(),published:publish,
     repository_url:form.repository_url?.trim()||null,demo_url:form.demo_url?.trim()||null,
     cover_url:form.cover_url?.trim()||null,
     technologies:techInput.split(',').map(x=>x.trim()).filter(Boolean).slice(0,20)};
   const result=editId==='new'?await db.from('projects').insert(payload).select().single():
     await db.from('projects').update(payload).eq('id',editId).select().single();
   setBusy(false);
   if(result.error){setMessage(result.error.message);return;}
   setProjects(old=>[result.data,...old.filter(x=>x.id!==result.data.id)]);
   setEditId(null);router.refresh();
 }
 async function remove(item:Project){
   if(!confirm(`Delete project "${item.title}"?`))return;
   const {error}=await db.from('projects').delete().eq('id',item.id);
   if(error){setMessage(error.message);return;}
   setProjects(old=>old.filter(x=>x.id!==item.id));router.refresh();
 }
 async function upload(file:File){
   if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>5*1024*1024){setMessage('Choose JPG, PNG, WebP or GIF under 5MB.');return;}
   setBusy(true);setMessage('');
   const ext:{[key:string]:string}={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
   const path=`projects/${crypto.randomUUID()}.${ext[file.type]}`;
   const {error}=await db.storage.from('blog-images').upload(path,file,{contentType:file.type});
   if(error)setMessage(error.message);
   else field('cover_url',db.storage.from('blog-images').getPublicUrl(path).data.publicUrl);
   setBusy(false);
 }
 return <main className={styles.page}>
   <div className={styles.header}><div><p>PRIVATE STUDIO / PORTFOLIO</p><h1>Projects<span>.</span></h1></div>
     <div className={styles.actions}><a href="/admin">← Writing Studio</a><a href="/projects" target="_blank">View projects ↗</a></div></div>
   {message&&<p role="alert" className={styles.alert}>{message}</p>}
   {editId===null?<><button type="button" onClick={()=>edit()} className={styles.primary}>+ New project</button>
     <div>{projects.map(p=><div className={styles.item} key={p.id}><div><b>{p.title}</b><small>{p.published?'Published':'Draft'} · /projects/{p.slug}</small></div>
       <div className={styles.actions}><button type="button" onClick={()=>edit(p)}>Edit</button><button type="button" onClick={()=>remove(p)}>Delete</button></div></div>)}</div>
     {projects.length===0&&<p>No projects yet. Add your first one.</p>}
   </>:<div className={styles.form}>
     <div className={styles.actions}><button type="button" onClick={()=>setEditId(null)}>← Back</button>
       <button type="button" disabled={busy} onClick={()=>save(false)}>Save draft</button><button type="button" className={styles.primary} disabled={busy} onClick={()=>save(true)}>Publish</button></div>
     <label>Project title<input value={form.title} onChange={e=>{field('title',e.target.value);if(editId==='new')field('slug',e.target.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));}}/></label>
     <label>URL slug<input value={form.slug} onChange={e=>field('slug',e.target.value)}/></label>
     <label>Summary<textarea rows={3} value={form.summary} onChange={e=>field('summary',e.target.value)}/></label>
     <label>Full project description (Markdown)<textarea rows={12} value={form.description} onChange={e=>field('description',e.target.value)}/></label>
     <label>Technologies (separate with commas)<input value={techInput} onChange={e=>setTechInput(e.target.value)} placeholder="Rust, Next.js, Supabase"/></label>
     <label>GitHub / Source URL<input type="url" value={form.repository_url??''} onChange={e=>field('repository_url',e.target.value)}/></label>
     <label>Demo URL<input type="url" value={form.demo_url??''} onChange={e=>field('demo_url',e.target.value)}/></label>
     <label>Cover image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={e=>{if(e.target.files?.[0])void upload(e.target.files[0]);e.target.value='';}}/></label>
     {form.cover_url&&<img className={styles.preview} src={form.cover_url} alt="Project cover"/>}
     <label><input type="checkbox" checked={form.featured} onChange={e=>field('featured',e.target.checked)}/> Feature this project</label>
     <label>Display order<input type="number" value={form.sort_order} onChange={e=>field('sort_order',Number(e.target.value)||0)}/></label>
   </div>}
 </main>;
}
