"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, X } from "lucide-react";
import { ANDROID_APK_URL } from "@/lib/app-download";

/** Login, sign-up and other form pages: the card would cover the form on a phone
 *  (it hid the email/password fields on /join and /account), so it stays off there. */
const FORM_PAGES = /^\/(join|account|book|pay|auth|login|admin)(\/|$)/;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** "Get the app" card. Android phones get the Rangritii app (APK download), iPhones get
 *  "Add to Home Screen" steps, other browsers that support it get the web-app install. */
export function InstallAppPrompt() {
  const pathname = usePathname() ?? "/";
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    // Already running as the installed app? Never show the prompt.
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true ||
      /RangritiiApp/i.test(navigator.userAgent); // inside the Android app
    setIsStandalone(standalone);
    if (standalone) return;

    // Respect a recent dismissal (3 days)
    const dismissedTime = localStorage.getItem("rangritii_pwa_dismissed");
    if (dismissedTime && Date.now() - Number(dismissedTime) < 3 * 24 * 60 * 60 * 1000) {
      return;
    }
    setDismissed(false);

    const ua = window.navigator.userAgent;
    setIsIOS(/iphone|ipad|ipod/i.test(ua));
    setIsAndroid(/android/i.test(ua));

    // Desktop Chrome/Edge fire this when the site qualifies for install
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setDismissed(true);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    localStorage.setItem("rangritii_pwa_dismissed", String(Date.now()));
  }

  if (isStandalone || dismissed || FORM_PAGES.test(pathname)) return null;
  if (!isAndroid && !isIOS && !deferredPrompt) return null;

  return (
    <div className="fixed bottom-[calc(var(--sab)+5rem)] left-4 right-4 z-50 mx-auto max-w-md animate-slide-up rounded-2xl border border-rani-200 bg-white/95 p-4 shadow-xl backdrop-blur-md sm:bottom-6 sm:left-auto sm:right-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="Rangritii app icon"
            className="h-11 w-11 shrink-0 rounded-xl shadow-sm"
          />
          <div>
            <p className="text-[15px] font-bold text-ink-900">Get the Rangritii App</p>
            <p className="text-[13px] text-ink-500">
              Always synced with the website — bookings, payments, everything in the app
            </p>
          </div>
        </div>
        <button
          onClick={handleDismiss}
          className="rounded-lg p-1 text-ink-400 hover:bg-cream-100 hover:text-ink-700"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {isAndroid ? (
        <>
          <a
            href={ANDROID_APK_URL}
            onClick={() => window.setTimeout(handleDismiss, 500)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-rani-700 py-3 text-[15px] font-bold text-white transition hover:bg-rani-800"
          >
            <Download className="h-5 w-5" /> Download Android App
          </a>
          <p className="mt-2 text-center text-[12px] leading-snug text-ink-500">
            Open the downloaded file and tap Install. If asked, allow installs from your browser.
          </p>
        </>
      ) : deferredPrompt ? (
        <button
          onClick={handleInstallClick}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-rani-700 py-3 text-[15px] font-bold text-white transition hover:bg-rani-800"
        >
          <Download className="h-5 w-5" /> Install Rangritii App
        </button>
      ) : (
        <div className="mt-3 rounded-xl bg-cream-100/80 p-2.5 text-[13px] leading-relaxed text-ink-700">
          <p className="flex items-center gap-1.5 font-semibold text-rani-800">
            <Share className="h-4 w-4 text-rani-700" /> To install on iPhone:
          </p>
          <p className="mt-1 text-ink-600">
            Tap the <strong>Share</strong> icon in your browser menu, then choose{" "}
            <strong>&apos;Add to Home Screen&apos;</strong>.
          </p>
        </div>
      )}
    </div>
  );
}
