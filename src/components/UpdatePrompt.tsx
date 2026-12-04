"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

/** The version this page was loaded with (set per deploy in next.config.ts). */
const LOADED_VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const CHECK_EVERY_MS = 60_000;

/** When a new version of the website is published, everyone who has Rangritii open
 *  — the Android app, an installed app or a browser tab — gets a pop-up to update.
 *  The app shows the live website, so reloading is all it takes: no new APK. */
export function UpdatePrompt() {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!LOADED_VERSION) return;
    let found = false;

    async function check() {
      if (found || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { version } = (await res.json()) as { version?: string };
        if (version && version !== LOADED_VERSION) {
          found = true;
          setReady(true);
        }
      } catch {
        /* offline — try again on the next check */
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const onFocus = () => void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    void check();

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  if (!ready || dismissed) return null;

  return (
    <div
      role="alertdialog"
      aria-label="Update available"
      className="fixed inset-x-0 bottom-[calc(var(--sab)+5rem)] z-[60] px-4 lg:bottom-6"
    >
      <div className="animate-slide-up mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink-900 p-4 text-white shadow-2xl">
        <RefreshCw className="h-5 w-5 shrink-0 text-marigold-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">A new version of Rangritii is ready</p>
          <p className="text-sm text-white/70">Update to get the latest changes.</p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 px-2 py-2 text-sm font-medium text-white/70"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-rani-800 active:bg-cream-200"
        >
          Update
        </button>
      </div>
    </div>
  );
}
