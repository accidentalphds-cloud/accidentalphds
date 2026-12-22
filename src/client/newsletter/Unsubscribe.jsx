"use client";
import { useState } from "react";
import { api } from "../admin/backend.js";

/** The code is after the # in the link, so it never reaches server logs. Nothing happens until the button is pressed. */
export default function Unsubscribe() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [state, setState] = useState("idle"); // idle | busy | done
  const [error, setError] = useState("");

  const go = async () => {
    setState("busy");
    setError("");
    try {
      await api("/api/newsletter/unsubscribe", { method: "POST", body: { token } });
      setState("done");
    } catch (err) {
      setError(err.status === 400 ? "This link isn't complete. Please open it again from the email." : "That didn't work. Please try again.");
      setState("idle");
    }
  };

  if (state === "done") return <p role="status">✓ You&apos;re unsubscribed, and your email address is deleted from our list.</p>;
  if (!token) return <p>Please open the unsubscribe link from one of our emails.</p>;
  return (
    <>
      <p>We&apos;ll delete your email address from our list.</p>
      <button className="btn btn-primary" onClick={go} disabled={state === "busy"}>{state === "busy" ? "One moment…" : "Unsubscribe"}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}
