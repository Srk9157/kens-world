'use client';
import { useState } from 'react';
import Link from 'next/link';
import { browserDb } from '@/lib/supabase-browser';
import styles from './inbox.module.css';

type Message = { id:string; name:string; email:string; subject:string; message:string; created_at:string; is_read:boolean };
export default function Inbox({ initial, initialError }: { initial: Message[]; initialError: string }) {
  const [messages,setMessages] = useState(initial);
  const [error,setError] = useState(initialError);
  const [busy,setBusy] = useState('');
  const db = browserDb();

  async function toggleRead(item: Message) {
    setBusy(item.id);setError('');
    const { error: failure } = await db.from('contact_messages').update({ is_read: !item.is_read }).eq('id',item.id).select('id').single();
    setBusy('');
    if (failure) return setError(failure.message);
    setMessages(old=>old.map(m=>m.id===item.id?{...m,is_read:!m.is_read}:m));
  }
  async function remove(item: Message) {
    if (!window.confirm('Permanently delete this contact message?')) return;
    setBusy(item.id);setError('');
    const { error: failure } = await db.from('contact_messages').delete().eq('id',item.id);
    setBusy('');
    if (failure) return setError(failure.message);
    setMessages(old=>old.filter(m=>m.id!==item.id));
  }
  return (
    <main className={styles.page}>
      <div className={styles.header}><div><p>PRIVATE WORKSPACE / COMMUNICATIONS</p><h1>Contact Inbox<span>.</span></h1></div><Link href="/admin">← Writing Studio</Link></div>
      <p className={styles.subtitle}>Latest 100 messages · {messages.filter(m=>!m.is_read).length} unread. Replies are sent from your own email app.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {!error && messages.length===0 && <p className={styles.empty}>No messages yet. New contact enquiries will appear here.</p>}
      <div className={styles.list}>
      {messages.map(item=><article key={item.id} className={styles.item}>
        <div className={styles.top}><div><span className={styles.status}>{item.is_read?'READ':'● UNREAD'}</span><h2>{item.subject}</h2></div><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></div>
        <p className={styles.sender}>From <strong>{item.name}</strong> · <a href={`mailto:${item.email}`}>{item.email}</a></p>
        <p className={styles.body}>{item.message}</p>
        <div className={styles.actions}><a className={styles.reply} href={`mailto:${item.email}?subject=${encodeURIComponent('Re: '+item.subject)}`}>Reply by email ↗</a><button disabled={busy===item.id} onClick={()=>toggleRead(item)}>{item.is_read?'Mark unread':'Mark read'}</button><button disabled={busy===item.id} onClick={()=>remove(item)} className={styles.delete}>Delete</button></div>
      </article>)}
      </div>
    </main>
  );
}
