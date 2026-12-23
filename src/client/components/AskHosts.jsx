"use client";
import { useState } from "react";
import { api } from "../admin/backend.js";

const EMPTY = { question: "", name: "", email: "", website: "" }; // website: hidden trap for bots

/** "Ask the hosts": listeners send a question without an account; hosts read it in Admin → Questions */
export default function AskHosts() {
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState("idle"); // idle | busy | done
  const [error, setError] = useState("");
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setState("busy");
    try {
      await api("/api/ask", { method: "POST", body: form });
      setForm(EMPTY);
      setState("done");
    } catch (err) {
      setError(err.status ? err.message : "Couldn't reach the website. Please check your connection and try again.");
      setState("idle");
    }
  };

  return (
    <section id="ask" className="newsletter ask" aria-labelledby="ask-title">
      <div>
        <h2 id="ask-title">Ask the hosts</h2>
        <p>Stuck on an application, a supervisor or what comes after the PhD? Send us your question. We pick questions to answer in our episodes.</p>
      </div>
      {state === "done" ? (
        <div className="ask-done" role="status">
          <p className="newsletter-done">✓ Thank you! The hosts have your question.</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setState("idle")}>Ask another one</button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <label className="field">
            <span>Your question</span>
            <textarea name="question" rows={4} required minLength={10} maxLength={1000} value={form.question} onChange={set}
              placeholder="How do I choose between two PhD offers?" />
          </label>
          <div className="field-row">
            <label className="field"><span>First name (optional)</span><input type="text" name="name" maxLength={60} autoComplete="given-name" value={form.name} onChange={set} /></label>
            <label className="field"><span>Email (optional)</span><input type="email" name="email" maxLength={254} autoComplete="email" inputMode="email" value={form.email} onChange={set} /></label>
          </div>
          <input className="newsletter-trap" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={set} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send question"}</button>
          <small>We may read your question in an episode, with your first name if you give it. Your email stays private and is only for a reply. See our <a href="/privacy">privacy page</a>.</small>
        </form>
      )}
    </section>
  );
}
