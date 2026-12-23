import Link from "next/link";
import { SITE_CONFIG } from "@/client/data/siteData";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Privacy | The Accidental PhDs",
  description: "What The Accidental PhDs website keeps about you, why, and how to have it deleted.",
  path: "/privacy"
});

/* Keep this in step with what the site really stores (see the collections in src/lib/data.ts) */
export default function PrivacyPage() {
  const email = SITE_CONFIG.email || "accidentalphds@gmail.com";
  const mail = <a href={`mailto:${email}`}>{email}</a>;
  return (
    <main className="legal">
      <Link href="/" className="legal-back">← The Accidental PhDs</Link>
      <h1>Privacy</h1>
      <p className="legal-date">Last updated: 23 December 2026</p>
      <p>
        The Accidental PhDs is a podcast by three hosts: Basil, Alok and Kartik. This page explains what our website
        (accidentalphds.com) keeps about you, why, and how to have it deleted. Questions? Write to {mail}.
      </p>

      <h2>If you only visit</h2>
      <p>You don&apos;t need an account to read the site. We don&apos;t use advertising or visitor tracking.</p>

      <h2>If you subscribe to our newsletter</h2>
      <p>
        We save your email address and the date you signed up, and use them only to send you new episodes and articles.
        Every newsletter has a link to unsubscribe, which deletes your address from our list. You can also write to {mail}.
      </p>

      <h2>If you send us a question</h2>
      <p>
        We save your question and the date, and your first name and email address if you give them. Only the hosts can see
        them. We may read your question in an episode, with your first name if you gave it, but never your email address,
        which we use only to reply to you. To have a question deleted, write to {mail}.
      </p>

      <h2>If you make an account or apply as a guest</h2>
      <ul>
        <li><strong>Your account:</strong> name, email address and an encrypted password. If you continue with Google, we get your name, email address and profile picture from Google, never your Google password.</li>
        <li><strong>Your profile and application:</strong> what you fill in, such as your phone number, location, role, institution, research field, links, availability, topic and story.</li>
        <li><strong>Your CV:</strong> if you add one, we save the original file and the text read from it with your application. Replacing or removing your CV deletes the old file, and deleting your application deletes it too.</li>
        <li><strong>Your conversation with us:</strong> chat messages, proposed recording dates and the episode questions. The hosts may also keep private notes about your application.</li>
      </ul>
      <p>We use this only to choose guests, prepare episodes and stay in touch with you. Only you and the hosts can see it.</p>

      <h2>If you record with us</h2>
      <ul>
        <li>The call asks for your camera and microphone. The website shows you when a recording is running.</li>
        <li>Recordings are kept on the hosts&apos; computers and may be saved in the podcast&apos;s own Google Drive.</li>
        <li>We make the recording to publish it as an episode, for example on YouTube and Spotify. Once an episode is public, anyone can see it.</li>
      </ul>

      <h2>How we use Google</h2>
      <ul>
        <li><strong>Google login</strong> is used only to sign you in.</li>
        <li><strong>Google Drive</strong> is connected only by the hosts, to save recordings in the podcast&apos;s own Drive. The website can see only the files it created there. It never asks guests for access to their Drive.</li>
        <li>We don&apos;t sell information we get from Google, use it for advertising, or use it to train AI models. Our use of it follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including its Limited Use requirements.</li>
      </ul>

      <h2>Who helps us run the site</h2>
      <p>
        These companies store or carry data for us: Vercel (website), MongoDB Atlas (database), Upstash (logins and live
        updates), Cloudflare (video calls) and Google (login, recordings and YouTube videos and pictures). They may process it
        outside your country. We never sell your information.
      </p>

      <h2>Cookies</h2>
      <p>
        We use cookies only to keep you signed in and to connect Google safely. Your browser also remembers small
        settings, such as chat messages you have hidden. If you play a YouTube video, YouTube may set its own cookies.
      </p>

      <h2>How long we keep it, and your choices</h2>
      <p>
        We keep your information while we may still make an episode with you, or until you ask us to delete it. You can ask
        us at any time to show, correct or delete what we have about you: write to {mail}. We may not be able to
        remove an episode everywhere once it has been published and shared. You can also complain to the data protection
        authority in your country.
      </p>
    </main>
  );
}
