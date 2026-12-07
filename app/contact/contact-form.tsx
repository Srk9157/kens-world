'use client';

import { useState, type FormEvent } from 'react';
import Script from 'next/script';
import styles from './contact.module.css';

declare global {
  interface Window { turnstile?: { reset: () => void }; }
}

export default function ContactForm({ siteKey }: { siteKey: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
      });
      const json = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !json.ok) {
        setStatus(json.message ?? 'Unable to send your message. Please try again.');
        window.turnstile?.reset();
        return;
      }
      setSent(true);
      setStatus('Message sent! Thank you for reaching out.');
      form.reset();
    } catch {
      setStatus('Connection problem. Check your internet connection and try again.');
      window.turnstile?.reset();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <form className={styles.form} onSubmit={submit} aria-label="Contact form">
        <div className={styles.double}>
          <label>Your name<input name="name" type="text" autoComplete="name" required minLength={2} maxLength={80} disabled={busy || sent} placeholder="Your name" /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} disabled={busy || sent} placeholder="you@example.com" /></label>
        </div>
        <label>Subject<input name="subject" type="text" required minLength={3} maxLength={140} disabled={busy || sent} placeholder="Collaboration, feedback, or a question" /></label>
        <label>Message<textarea name="message" rows={8} required minLength={10} maxLength={5000} disabled={busy || sent} placeholder="Tell me a little about what you have in mind…" /></label>
        <div className={styles.trap} aria-hidden="true">
          <label>Leave this field empty<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
        </div>
        {!sent && <div className="cf-turnstile" data-sitekey={siteKey} data-theme="auto" aria-label="Spam protection challenge" />}
        <div className={styles.actions}>
          <button type="submit" disabled={busy || sent} className={styles.send}>{busy ? 'Sending…' : sent ? 'Message sent' : 'Send message ↗'}</button>
          <span role="status" aria-live="polite" className={styles.status}>{status}</span>
        </div>
      </form>
    </>
  );
}
