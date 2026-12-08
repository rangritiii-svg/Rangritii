"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { RefreshCw, Sparkles } from "lucide-react";

/** The version this page was loaded with (set per deploy in next.config.ts). */
const LOADED_VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const CHECK_EVERY_MS = 60_000;
/** After "Later", ask again after this long (or when the app is opened again). */
const REMIND_AFTER_MS = 10 * 60_000;
/** Pages where someone may be typing: show a small bar instead of a pop-up. */
const FORM_PAGES = /^\/(book|pay|join|admin\/artists\/new|admin\/artists\/[^/]+\/edit)/;

/** When a new version of the website is published, everyone who has Rangritii open
 *  — the Android app, an installed app or a browser tab — gets a pop-up to update.
 *  The app shows the live website, so reloading is all it takes: no new APK. */
export function UpdatePrompt() {
  const pathname = usePathname() ?? "/";
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");
  const [snoozedUntil, setSnoozedUntil] = useState(0);
  const [now, setNow] = useState(0);
  const [updating, setUpdating] = useState(false);
  const found = useRef(false);

  useEffect(() => {
    if (!LOADED_VERSION) return;

    async function check() {
      setNow(Date.now());
      if (found.current || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string; note?: string };
        if (data.version && data.version !== LOADED_VERSION) {
          found.current = true;
          setNote(data.note ?? "");
          setReady(true);
        }
      } catch {
        /* offline — try again on the next check */
      }
    }

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      // Opening the app again counts as "later" being over.
      setSnoozedUntil(0);
      void check();
    };
    const onFocus = () => void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    void check();

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, []);

  if (!ready || now < snoozedUntil) return null;

  const later = () => {
    const t = Date.now();
    setNow(t);
    setSnoozedUntil(t + REMIND_AFTER_MS);
  };
  const update = () => {
    setUpdating(true);
    window.location.reload();
  };

  // Someone filling in a form: don't cover it, just a small bar.
  if (FORM_PAGES.test(pathname)) {
    return (
      <div
        role="status"
        className="fixed inset-x-0 bottom-[calc(var(--sab)+5rem)] z-[60] px-4 lg:bottom-6"
      >
        <div className="animate-slide-up mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink-900 p-4 text-white shadow-2xl">
          <RefreshCw className="h-5 w-5 shrink-0 text-marigold-300" aria-hidden />
          <p className="min-w-0 flex-1 text-[15px] font-semibold">Rangritii has an update</p>
          <button type="button" onClick={later} className="shrink-0 px-2 py-2 text-sm font-medium text-white/70">
            Later
          </button>
          <button
            type="button"
            onClick={update}
            className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-rani-800 active:bg-cream-200"
          >
            Update
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-900/50 p-4 pb-[calc(var(--sab)+1rem)] sm:items-center">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="update-title"
        aria-describedby="update-desc"
        className="animate-slide-up w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
      >
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rani-50 text-rani-700">
          <Sparkles className="h-7 w-7" aria-hidden />
        </span>
        <h2 id="update-title" className="mt-4 font-display text-[24px] leading-tight text-ink-900">
          Rangritii has been updated
        </h2>
        <p id="update-desc" className="mt-2 text-[15px] text-ink-700">
          {note ? (
            <>
              <span className="font-semibold text-ink-900">What&apos;s new:</span> {note}
            </>
          ) : (
            "New features and fixes are ready. Update to get the latest version."
          )}
        </p>
        <button
          type="button"
          onClick={update}
          disabled={updating}
          autoFocus
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-rani-700 py-3.5 text-[16px] font-semibold text-white active:bg-rani-800 disabled:opacity-70"
        >
          <RefreshCw className={`h-5 w-5 ${updating ? "animate-spin" : ""}`} aria-hidden />
          {updating ? "Updating…" : "Update now"}
        </button>
        <button type="button" onClick={later} className="mt-2 w-full py-2.5 text-[15px] font-medium text-ink-500">
          Later
        </button>
      </div>
    </div>
  );
}
