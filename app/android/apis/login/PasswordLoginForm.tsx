"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "@/app/admin/login/page.module.css";

export function PasswordLoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = String(data.get("username") ?? "");
    const password = String(data.get("password") ?? "");
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/android/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        setError(result.error || "Unable to sign in. Please try again.");
        return;
      }
      form.reset();
      router.replace("/android/apis/display_data");
    } catch { setError("Unable to connect. Please try again."); }
    finally { setPending(false); }
  }

  return (
    <form action="/api/android/login" method="post" onSubmit={signIn} className={styles.form} aria-busy={pending} aria-describedby={error ? "team-login-error" : undefined}>
      <div className={styles.field}>
        <label htmlFor="team-username">Username</label>
        <input id="team-username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Enter your admin username" required minLength={3} maxLength={64} pattern="[a-zA-Z0-9_.\-]+" disabled={pending} />
      </div>
      <div className={styles.field}>
        <label htmlFor="team-password">Password</label>
        <div className={styles.passwordField}>
          <input id="team-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" required maxLength={256} disabled={pending} />
          <button className={styles.passwordToggle} type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} aria-controls="team-password" onClick={() => setShowPassword((visible) => !visible)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
              {showPassword && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
      </div>
      <button type="submit" className={styles.submit} disabled={pending}>{pending ? "Signing in…" : "Sign in"} <span aria-hidden="true">→</span></button>
      <p id="team-login-error" className={styles.status} role="alert">{error}</p>
    </form>
  );
}
