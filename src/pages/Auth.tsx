import { FormEvent, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";

export default function AuthPage({ mode }: { mode: "login" | "signup" | "reset" }) {
  const { session } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  if (session) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setInfo("");
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error; nav("/");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
        if (error) throw error;
        if (!data.session) setInfo("Check your email to confirm your account, then log in.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login` });
        if (error) throw error; setInfo("Password reset link sent. Check your inbox.");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong."); }
    setBusy(false);
  }

  const title = { login: "Welcome back", signup: "Create your account", reset: "Reset your password" }[mode];
  return (
    <div className="grid min-h-full place-items-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-surface p-7">
        <div>
          <div className="text-xl font-semibold text-accent">Studora</div>
          <p className="text-sm text-muted">Learn smarter. Not harder.</p>
        </div>
        <h1 className="text-lg font-semibold">{title}</h1>
        {mode === "signup" && <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required aria-label="Your name" />}
        <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required aria-label="Email" />
        {mode !== "reset" && <input className="input" type="password" placeholder="Password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required aria-label="Password" />}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {info && <p role="status" className="text-sm text-accent2">{info}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : { login: "Log in", signup: "Sign up", reset: "Send reset link" }[mode]}</button>
        <div className="flex justify-between text-sm text-muted">
          {mode === "login" ? <><Link className="hover:text-ink" to="/signup">Create account</Link><Link className="hover:text-ink" to="/reset">Forgot password?</Link></> : <Link className="hover:text-ink" to="/login">Back to log in</Link>}
        </div>
      </form>
    </div>
  );
}
