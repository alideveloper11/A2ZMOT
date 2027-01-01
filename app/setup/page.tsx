import type { Metadata } from "next";
import { SetupForm } from "./SetupForm";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Initial Setup | A2Z MOT Testing",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Rendering this page must not connect to a database: tables may not exist yet.
export default function SetupPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="setup-title">
        <p className={styles.kicker}>A2Z MOT · INITIAL SETUP</p>
        <h1 id="setup-title">Set up your workspace</h1>
        <p className={styles.description}>Prepare the database and create one admin account for both enquiry portals. Existing enquiries and admin accounts will be kept.</p>
        <SetupForm />
      </section>
    </main>
  );
}
