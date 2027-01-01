"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import styles from "./page.module.css";

export function SetupForm() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState("");

  async function setup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    setError("");
    if (password !== data.get("confirmPassword")) {
      setError("The passwords do not match.");
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/setup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupKey: data.get("setupKey"), username: data.get("username"), password }),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        setError(result.error || "Setup could not finish. Please try again.");
        return;
      }
      form.reset();
      setFinished(result.adminCreated
        ? "Setup is complete. Your admin account is ready for both enquiry portals. Remove the setup page and endpoint from your deployment now."
        : "Database setup is complete. Your existing admin accounts were kept; sign in with your existing credentials. Remove the setup page and endpoint from your deployment now.");
    } catch {
      setError("Unable to confirm the setup result. Check your connection and retry. Existing enquiries and admin accounts will be kept.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (finished) return (
    <div>
      <p className={styles.success} role="status">{finished}</p>
      <div className={styles.links}>
        <Link href="/admin/login">Admin sign in →</Link>
        <Link href="/android/apis/login">Android enquiries sign in →</Link>
      </div>
    </div>
  );

  return (
    <form action="/api/setup" method="post" onSubmit={setup} aria-busy={pending} aria-describedby="setup-note">
      <fieldset className={styles.fields} disabled={pending}>
        <legend className={styles.srOnly}>Setup credentials</legend>
        <div className={styles.field}>
          <label htmlFor="setup-key">Setup key</label>
          <input id="setup-key" name="setupKey" type="password" autoComplete="off" required minLength={32} maxLength={256} aria-describedby="setup-key-note" />
          <small id="setup-key-note">Enter the private setup key configured for this deployment.</small>
        </div>
        <div className={styles.field}>
          <label htmlFor="setup-username">Admin username</label>
          <input id="setup-username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={64} pattern="[a-zA-Z0-9_.\-]+" />
        </div>
        <div className={styles.field}>
          <label htmlFor="setup-password">Admin password</label>
          <input id="setup-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={256} aria-describedby="setup-password-note" />
          <small id="setup-password-note">Use at least 12 characters. Save this password for both portals.</small>
        </div>
        <div className={styles.field}>
          <label htmlFor="setup-confirm-password">Confirm admin password</label>
          <input id="setup-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={256} />
        </div>
        <button className={styles.submit} type="submit">{pending ? "Setting up…" : "Set up database and admin"}</button>
      </fieldset>
      <p id="setup-note" className={styles.note}>If an admin account already exists, it will be kept and the new credentials above will not be used. Remove the setup page and endpoint after successful setup.</p>
      <p className={styles.status} role="status">{pending ? "Preparing your workspace. Please keep this page open." : ""}</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </form>
  );
}
