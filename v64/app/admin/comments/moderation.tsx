'use client';
import {useState} from 'react';
import Link from 'next/link';
import {browserDb} from '@/lib/supabase-browser';
import styles from './moderation.module.css';
type Comment={id:string;post_id:string;author_name:string;body:string;approved:boolean;created_at:string};
export default function Moderation({initial,errorMessage}:{initial:Comment[];errorMessage:string}){
 const [items,setItems]=useState(initial);const [busy,setBusy]=useState('');const [notice,setNotice]=useState(errorMessage);
 const db=browserDb();
 async function change(item:Comment,action:'approve'|'hide'|'delete'){
   if(action==='delete'&&!window.confirm('Permanently delete this comment?'))return;
   setBusy(item.id);setNotice('');
   const response=action==='delete'?await db.from('post_comments').delete().eq('id',item.id):
     await db.from('post_comments').update({approved:action==='approve'}).eq('id',item.id);
   setBusy('');
   if(response.error){setNotice(response.error.message);return;}
   if(action==='delete')setItems(old=>old.filter(x=>x.id!==item.id));
   else setItems(old=>old.map(x=>x.id===item.id?{...x,approved:action==='approve'}:x));
 }
 return <main className={styles.main}><Link href="/admin">← Writing Studio</Link><h1>Comment moderation</h1>
 <p>{items.filter(x=>!x.approved).length} awaiting review · {items.length} total recent comments</p>
 {notice&&<p role="alert">{notice}</p>}
 {items.map(item=><article key={item.id} className={styles.item}>
   <div className={styles.meta}><strong>{item.author_name}</strong> · {item.approved?'Approved':'Pending'} · {new Date(item.created_at).toLocaleString('en-IN')}</div>
   <p>{item.body}</p>
   <div className={styles.actions}>
     <button disabled={busy===item.id} onClick={()=>change(item,item.approved?'hide':'approve')}>{item.approved?'Hide':'Approve'}</button>
     <button disabled={busy===item.id} onClick={()=>change(item,'delete')}>Delete</button>
   </div>
 </article>)}
 {items.length===0&&<p>No comments submitted yet.</p>}
 </main>;
}
