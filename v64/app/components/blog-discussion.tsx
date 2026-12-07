'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Script from 'next/script';
import styles from './blog-discussion.module.css';

type Comment = { id:string; author_name:string; body:string; created_at:string };
export default function BlogDiscussion({postId,siteKey}:{postId:string;siteKey:string}) {
 const [comments,setComments] = useState<Comment[]>([]);
 const [likes,setLikes] = useState(0);
 const [message,setMessage] = useState('');
 const [busy,setBusy] = useState(false);
 const [reacting,setReacting] = useState(false);
 const load = useCallback(async () => {
   try {const result=await fetch(`/api/blog-interactions?post_id=${encodeURIComponent(postId)}`,{cache:'no-store'});
     if(!result.ok)return; const data=await result.json();setComments(data.comments||[]);setLikes(data.likes||0);
   }catch{/* network unavailable */}
 },[postId]);
 useEffect(()=>{void load()},[load]);
 async function comment(event:FormEvent<HTMLFormElement>) {
   event.preventDefault();if(busy)return;
   const form=event.currentTarget;
   const data=new FormData(form);data.set('action','comment');data.set('post_id',postId);
   setBusy(true);setMessage('');
   try {
     const result=await fetch('/api/blog-interactions',{method:'POST',body:data});
     const json=await result.json();setMessage(json.message||'Unable to submit.');
     if(result.ok&&json.ok)form.reset();
     window.turnstile?.reset();
   }catch{setMessage('Connection error. Please try again.');window.turnstile?.reset();}
   finally{setBusy(false)}
 }
 async function react() {
   if(reacting)return;setReacting(true);
   const data=new FormData();data.set('action','like');data.set('post_id',postId);
   try{const res=await fetch('/api/blog-interactions',{method:'POST',body:data});if(res.ok)await load();}
   finally{setReacting(false)}
 }
 return <section className={styles.discussion} aria-label="Article discussion">
   <h2>Join the conversation</h2>
   <div className={styles.reaction}><button type="button" onClick={react} disabled={reacting} aria-label="Like this article">♡ Like this article</button><span>{likes} likes</span></div>
   <h3>Comments</h3>
   {comments.length===0?<p className={styles.muted}>No approved comments yet. Be the first to share a thought.</p>:comments.map(c=><article className={styles.comment} key={c.id}>
     <div><strong>{c.author_name}</strong><time dateTime={c.created_at}>{new Date(c.created_at).toLocaleDateString('en-IN',{dateStyle:'medium'})}</time></div>
     <p>{c.body}</p>
   </article>)}
   {siteKey&&<>
     <h3>Leave a comment</h3>
     <p className={styles.muted}>Comments are reviewed before becoming public. Do not share private information.</p>
     <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
     <form onSubmit={comment} className={styles.form}>
       <label>Name<input name="name" minLength={2} maxLength={60} required disabled={busy} placeholder="Your display name" /></label>
       <label>Comment<textarea name="body" minLength={5} maxLength={1200} rows={5} required disabled={busy} placeholder="Share your thoughts…" /></label>
       <div className={styles.trap} aria-hidden="true"><input name="website" autoComplete="off" tabIndex={-1}/></div>
       <div className="cf-turnstile" data-sitekey={siteKey} data-theme="auto" />
       <button type="submit" disabled={busy}>{busy?'Sending…':'Submit for review'}</button>
       <p role="status" aria-live="polite">{message}</p>
     </form>
   </>}
 </section>;
}
