"use client";
import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

export default function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    const sb = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const { error } = await sb.auth.signInWithOtp({
      email, options: { emailRedirectTo: `${location.origin}/today` },
    });
    if (error) setError(error.message); else setSent(true);
  }

  return (
    <div className="app" style={{ maxWidth: 420, paddingTop: 64 }}>
      <h1>4JURIS</h1>
      <p style={{ color: "var(--ink-2)" }}>Docket safety and money clarity for your practice.</p>
      {sent ? (
        <div className="card">Check your email for the sign-in link.</div>
      ) : (
        <form onSubmit={sendLink} className="card">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="attorney@firm.ph" />
          {error && <div className="s" style={{ color: "var(--danger)", marginBottom: 8 }}>{error} Try again.</div>}
          <button className="primary" type="submit">Send sign-in link</button>
        </form>
      )}
    </div>
  );
}
