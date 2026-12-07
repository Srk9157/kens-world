import type { Metadata } from 'next';
import ContactForm from './contact-form';
import styles from './contact.module.css';

export const metadata: Metadata = {
  title: 'Contact',
  description: "Get in touch with ken's-world about projects, collaboration, or feedback.",
  alternates: { canonical: 'https://kens-world.sitey.my/contact' },
};

export default function ContactPage() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
  return (
    <main className={styles.page}>
      <div className={styles.intro}>
        <span className={styles.eyebrow}>KEN'S-WORLD / GET IN TOUCH</span>
        <h1>Let's <em>connect.</em></h1>
        <p>Have a project idea, collaboration opportunity, or a thought to share? Send a message below. I'll read it in my private inbox.</p>
      </div>
      {siteKey ? <ContactForm siteKey={siteKey} /> : (
        <div className={styles.notice} role="status">
          The contact form is not configured yet. Please check back soon.
        </div>
      )}
      <p className={styles.privacy}>Your message and email address are used only to respond to your enquiry. Please don't send passwords or sensitive information.</p>
    </main>
  );
}
