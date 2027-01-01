"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { AndroidEnquiriesTable } from "@/lib/android-enquiries/types";
import { ANDROID_ENQUIRIES_PAGE_SIZE, paginateAndroidEnquiries } from "@/lib/android-enquiries/pagination";
import styles from "./page.module.css";

const pageHref = (page: number) => page === 1 ? "/android/apis/display_data" : `/android/apis/display_data?page=${page}`;

export function EnquiriesTable() {
  const router = useRouter();
  const params = useSearchParams();
  const [table, setTable] = useState<AndroidEnquiriesTable | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const clearDialog = useRef<HTMLDialogElement>(null);
  const clearBusy = useRef(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [clearMessage, setClearMessage] = useState("");
  const tableScroll = useRef<HTMLDivElement>(null);
  const refreshBusy = useRef(false);
  const refreshRequest = useRef<AbortController | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [refreshError, setRefreshError] = useState("");
  const data = table ? paginateAndroidEnquiries(table, params.getAll("page")) : null;

  useEffect(() => {
    tableScroll.current?.scrollTo({ top: 0, left: 0 });
  }, [data?.page]);
  const fetchFreshData = useCallback((signal?: AbortSignal) => {
    if (signal?.aborted || (refreshBusy.current && !refreshRequest.current?.signal.aborted)) return;
    refreshBusy.current = true;
    const controller = new AbortController();
    refreshRequest.current = controller;
    return fetch("/api/android/enquiries", {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000), ...(signal ? [signal] : [])]),
    }).then(async response => {
      const result = await response.json();
      if (controller.signal.aborted || signal?.aborted) return;
      if (!response.ok || result.success !== true) {
        if (response.status === 401) {
          setTable(null);
          router.replace("/android/apis/login");
        }
        setRefreshError(result.error || "Unable to refresh enquiries. Please try again.");
        return;
      }
      if (!result.data || !Array.isArray(result.data.headers) || !Array.isArray(result.data.rows)) {
        setRefreshError("The service returned an unexpected response. Your current enquiries are still displayed.");
        return;
      }
      setTable(result.data);
      tableScroll.current?.scrollTo({ top: 0, left: 0 });
    }).catch(() => {
      if (!controller.signal.aborted && !signal?.aborted) setRefreshError("Unable to refresh enquiries. Your current data is still displayed. Please try again.");
    }).finally(() => {
      if (refreshRequest.current === controller) {
        refreshBusy.current = false;
        setRefreshing(false);
        refreshRequest.current = null;
      }
    });
  }, [router]);

  useEffect(() => {
    // Discard records cached by the old PHP-backed portal implementation.
    try { window.sessionStorage.removeItem("a2z.team.enquiries.v1"); } catch { /* Storage may be unavailable. */ }
    const controller = new AbortController();
    void fetchFreshData(controller.signal);
    return () => { controller.abort(); refreshRequest.current?.abort(); };
  }, [fetchFreshData]);

  function refresh() {
    if (clearBusy.current) return;
    setRefreshing(true);
    setRefreshError("");
    setClearMessage("");
    void fetchFreshData();
  }

  async function clearEnquiries(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (clearBusy.current) return;
    clearBusy.current = true;
    setClearing(true);
    setClearError("");
    setClearMessage("");
    refreshRequest.current?.abort();
    try {
      const response = await fetch("/api/android/enquiries", { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        if (response.status === 401) {
          clearDialog.current?.close();
          setTable(null);
          router.replace("/android/apis/login");
        }
        setClearError(result.error || "Unable to clear enquiries. Please try again.");
        return;
      }
      setTable(current => current ? { ...current, rows: [] } : current);
      setRefreshError("");
      setClearMessage("All Android enquiries have been cleared.");
      clearDialog.current?.close();
      router.replace(pageHref(1));
    } catch {
      setClearError("Unable to clear enquiries. Please try again.");
    } finally {
      clearBusy.current = false;
      setClearing(false);
    }
  }

  async function signOut() {
    if (signingOut || clearBusy.current) return;
    setSigningOut(true);
    refreshRequest.current?.abort();
    setTable(null);
    try {
      const response = await fetch("/api/android/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      router.replace("/android/apis/login");
    } catch {
      setRefreshError("Unable to sign out. Please try again.");
    } finally { setSigningOut(false); }
  }

  if (!data) return <main className={styles.loading} role="status">{refreshError
    ? <div><p role="alert">{refreshError}</p><button type="button" disabled={refreshing || signingOut} onClick={refresh}>Try again</button><button type="button" disabled={signingOut} onClick={signOut}>Sign out</button></div>
    : "Loading enquiries…"}</main>;
  const first = data.total ? (data.page - 1) * ANDROID_ENQUIRIES_PAGE_SIZE + 1 : 0;
  const last = Math.min(data.page * ANDROID_ENQUIRIES_PAGE_SIZE, data.total);
  const pages = [...new Set([1, data.page - 1, data.page, data.page + 1, data.pageCount])].filter(page => page >= 1 && page <= data.pageCount).sort((a, b) => a - b);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><Image src="/images/brand/a2z-mot-logo.png" alt="" width={36} height={37} /><span>A2Z MOT<small>TEAM ENQUIRIES</small></span></Link>
        <div className={styles.headerActions}><Link href="/">View website <span aria-hidden="true">↗</span></Link><button type="button" disabled={signingOut || clearing} onClick={signOut}>{signingOut ? "Signing out…" : "Sign out"}</button></div>
      </header>
      <main className={styles.content}>
        <div className={styles.heading}><p>TEAM WORKSPACE</p><h1>Customer enquiries</h1></div>
        <section className={styles.card} aria-labelledby="table-title">
          <div className={styles.toolbar}>
            <div><h2 id="table-title">All enquiries <span>{data.total}</span></h2><p className={styles.refreshStatus} role="status">{refreshing ? "Fetching the latest enquiries…" : clearMessage}</p>{refreshError && <p className={styles.refreshError} role="alert">{refreshError}</p>}</div>
            <div className={styles.tableActions}>
              <p>20 entries per page</p>
              <button className={styles.refreshButton} type="button" onClick={refresh} disabled={refreshing || signingOut || clearing}>
                <svg className={refreshing ? styles.spinning : undefined} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 7a7 7 0 0 1 11.6-1.7L20 8M4 16l2.3 2.7A7 7 0 0 0 17.9 17" /></svg>
                {refreshing ? "Refreshing…" : "Refresh"}
              </button>
              <button className={styles.clearButton} type="button" disabled={!data.total || refreshing || signingOut || clearing} onClick={() => { setClearError(""); clearDialog.current?.showModal(); }}>Clear</button>
            </div>
          </div>
          <div ref={tableScroll} className={styles.tableScroll} tabIndex={0} role="region" aria-label="Enquiry results" aria-busy={refreshing}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>Enquiries, page {data.page} of {data.pageCount}. Twenty entries per page.</caption>
              <thead><tr>{data.headers.map((header, index) => <th scope="col" key={index}>{header}</th>)}</tr></thead>
              <tbody>
                {data.rows.map((row, rowIndex) => <tr key={`${data.page}-${rowIndex}`}>{row.map((cell, colIndex) => <td key={colIndex}>{cell || "—"}</td>)}</tr>)}
                {!data.total && <tr><td colSpan={data.headers.length} className={styles.empty}><h3>No enquiries yet</h3><p>There are no enquiries to display.</p></td></tr>}
              </tbody>
            </table>
          </div>
          <footer className={styles.footer}>
            <p role="status">Showing <strong>{first}–{last}</strong> of <strong>{data.total}</strong> enquiries</p>
            <nav aria-label="Enquiries pagination" className={styles.pagination}>
              {data.page > 1 ? <Link href={pageHref(data.page - 1)} prefetch={false}>Previous</Link> : <span aria-disabled="true">Previous</span>}
              {pages.map((page, index) => <span className={styles.pageGroup} key={page}>{index > 0 && page - pages[index - 1] > 1 && <span className={styles.ellipsis}>…</span>}{page === data.page ? <span aria-current="page" aria-label={`Page ${page}`} className={styles.current}>{page}</span> : <Link href={pageHref(page)} prefetch={false} aria-label={`Page ${page}`}>{page}</Link>}</span>)}
              {data.page < data.pageCount ? <Link href={pageHref(data.page + 1)} prefetch={false}>Next</Link> : <span aria-disabled="true">Next</span>}
            </nav>
          </footer>
        </section>
      </main>
      <dialog ref={clearDialog} className={styles.clearDialog} aria-labelledby="clear-enquiries-title" aria-describedby="clear-enquiries-description" onCancel={event => { if (clearBusy.current) event.preventDefault(); }}>
        <form onSubmit={clearEnquiries} aria-busy={clearing}>
          <h2 id="clear-enquiries-title">Clear all enquiries?</h2>
          <p id="clear-enquiries-description">Are you sure you want to clear all Android enquiry data? This permanently deletes every Android enquiry across all pages and cannot be undone.</p>
          {clearError && <p className={styles.refreshError} role="alert">{clearError}</p>}
          <div className={styles.dialogActions}>
            <button type="button" autoFocus disabled={clearing} onClick={() => clearDialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={clearing}>{clearing ? "Clearing…" : "Yes, clear all data"}</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
