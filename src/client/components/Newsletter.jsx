"use client";
import { useState } from "react";
import { api } from "../admin/backend.js";

/** Newsletter sign-up box (home page, Insights and the end of each article) */
export default function Newsletter() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // hidden trap for bots
  const [state, setState] = useState("idle"); // idle | busy | done
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setState("busy");
    try {
      await api("/api/newsletter", { method: "POST", body: { email, website } });
      setState("done");
    } catch (err) {
      setError(err.status ? err.message : "Couldn't reach the website. Please check your connection and try again.");
      setState("idle");
    }
  };

  return (
    <section id="newsletter" className="newsletter" aria-labelledby="newsletter-title">
      <div>
        <h2 id="newsletter-title">Get new episodes by email</h2>
        <p>New episodes and practical guides for researchers. No spam.</p>
      </div>
      {state === "done" ? (
        <p className="newsletter-done" role="status">✓ Thank you! You&apos;re on the list.</p>
      ) : (
        <form onSubmit={submit}>
          <div className="newsletter-row">
            <input type="email" name="email" required maxLength={254} autoComplete="email" inputMode="email" placeholder="you@university.edu"
              aria-label="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn btn-primary" disabled={state === "busy"}>{state === "busy" ? "Signing up…" : "Subscribe"}</button>
          </div>
          <input className="newsletter-trap" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
            value={website} onChange={(e) => setWebsite(e.target.value)} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <small>By subscribing you agree to get our emails. You can unsubscribe at any time. See our <a href="/privacy">privacy page</a>.</small>
        </form>
      )}
    </section>
  );
}
