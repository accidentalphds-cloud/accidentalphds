import { useState } from "react";
import { backendConfigured, guestSignIn, guestSignUp } from "../admin/backend.js";
import GoogleButton from "../components/GoogleButton.jsx";

/** Guest "Create account" / "Log in" box */
export default function AuthForm({ initialMode = "signup", intro, onDone }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (mode === "signup" && !name.trim()) return setError("Please enter your name.");
    if (password.length < 8 && (mode === "signup" || backendConfigured)) return setError("Your password needs at least 8 characters.");
    setBusy(true);
    try {
      if (mode === "signup") {
        const { needsConfirmation } = await guestSignUp({ name, email, password });
        if (needsConfirmation) {
          setInfo("Account created. Please confirm your email address using the link we sent, then log in.");
          setMode("login");
          return;
        }
      } else {
        await guestSignIn(email, password);
      }
      onDone?.();
    } catch (ex) {
      setError(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth-box" onSubmit={submit}>
      <div className="auth-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); }}>
          Create account
        </button>
        <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>
          Log in
        </button>
      </div>

      {intro && <p className="auth-intro">{intro}</p>}
      <GoogleButton label={mode === "signup" ? "Sign up with Google" : "Continue with Google"} />
      {!backendConfigured && (
        <p className="admin-demo">
          <strong>Demo mode:</strong> accounts are kept in this browser only and any password of 8+ characters works.
        </p>
      )}

      {mode === "signup" && (
        <label className="field">
          <span>Full name</span>
          <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
      )}
      <label className="field">
        <span>Email</span>
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>Password{mode === "signup" ? " (at least 8 characters)" : ""}</span>
        <input
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === "signup" ? 8 : undefined}
        />
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}
      {info && <p className="auth-info">{info}</p>}

      <button className="btn btn-primary btn-block" disabled={busy}>
        {busy ? "Please wait…" : mode === "signup" ? "Create my guest account" : "Log in"}
      </button>
      <p className="auth-switch">
        {mode === "signup" ? (
          <>Already have an account? <button type="button" onClick={() => setMode("login")}>Log in</button></>
        ) : (
          <>New here? <button type="button" onClick={() => setMode("signup")}>Create an account</button></>
        )}
      </p>
    </form>
  );
}
