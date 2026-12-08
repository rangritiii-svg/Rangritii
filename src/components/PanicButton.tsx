"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Phone, ShieldAlert, UserRound } from "lucide-react";
import { artistPanicAction } from "@/app/(store)/account/actions";

export type PanicBooking = {
  id: string;
  label: string; // e.g. "Priya — 12 Dec, Mansarovar"
  address: string;
  isToday: boolean;
};

const TRUSTED_KEY = "rangritii.trustedContact";

/** 10-digit Indian numbers get +91; anything longer is used as typed. */
function waNumber(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  return d;
}

type Loc = { lat: number; lng: number; acc: number } | null;

function getLocation(): Promise<Loc> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
}

/**
 * Artist safety button. One tap:
 *  1. alerts the Rangritii admin panel (with GPS + the booking address),
 *  2. then shows big buttons to call 112 and to WhatsApp her live location
 *     to Rangritii and to her own trusted contact.
 */
export function PanicButton({
  artistName,
  bookings,
  adminWhatsapp,
}: {
  artistName: string;
  bookings: PanicBooking[];
  adminWhatsapp: string;
}) {
  const [stage, setStage] = useState<"idle" | "sending" | "sent">("idle");
  const [bookingId, setBookingId] = useState<string>(bookings.find((b) => b.isToday)?.id ?? "");
  const [loc, setLoc] = useState<Loc>(null);
  const [alertError, setAlertError] = useState("");
  const [trusted, setTrusted] = useState("");
  const [trustedDraft, setTrustedDraft] = useState("");
  const [editTrusted, setEditTrusted] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(TRUSTED_KEY) ?? "";
    setTrusted(saved);
    setTrustedDraft(saved);
  }, []);

  async function trigger() {
    setStage("sending");
    setAlertError("");
    const l = await getLocation();
    setLoc(l);
    const r = await artistPanicAction(bookingId || null, l?.lat ?? null, l?.lng ?? null, l?.acc ?? null);
    if (!r.ok) setAlertError(r.error);
    setStage("sent");
  }

  function saveTrusted() {
    const v = trustedDraft.trim();
    window.localStorage.setItem(TRUSTED_KEY, v);
    setTrusted(v);
    setEditTrusted(false);
  }

  const booking = bookings.find((b) => b.id === bookingId);
  const mapLink = loc ? `https://maps.google.com/?q=${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}` : "";
  const message = [
    `🚨 SOS — ${artistName} (Rangritii artist) needs help NOW.`,
    mapLink ? `My location: ${mapLink}` : "",
    booking?.address ? `Booking address: ${booking.address}` : "",
    "Please call me immediately.",
  ]
    .filter(Boolean)
    .join("\n");
  const waLink = (n: string) => `https://wa.me/${waNumber(n)}?text=${encodeURIComponent(message)}`;
  const big = "flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-[17px] font-bold";

  return (
    <div className="rounded-3xl border-2 border-rani-200 bg-rani-50 p-4 sm:p-5">
      <p className="flex items-center gap-2 text-[17px] font-semibold text-rani-900">
        <ShieldAlert className="h-5 w-5" /> Safety — Panic button
      </p>

      {stage === "idle" && (
        <>
          <p className="mt-1 text-sm text-rani-900/80">
            Feel unsafe at a booking? Press it. Rangritii is alerted with your location at once, and you can call 112
            and send your location on WhatsApp.
          </p>
          {bookings.length > 0 && (
            <label className="mt-3 block text-sm text-ink-700">
              Which booking are you at?
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-[15px]"
              >
                <option value="">Not at a booking</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            onClick={trigger}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-red-600 py-5 text-xl font-extrabold tracking-wide text-white shadow-lg active:bg-red-700"
          >
            <ShieldAlert className="h-6 w-6" /> SOS — I need help
          </button>
        </>
      )}

      {stage === "sending" && (
        <p className="mt-4 rounded-2xl bg-white p-4 text-center text-[16px] font-semibold text-rani-900">
          Sending alert and finding your location…
        </p>
      )}

      {stage === "sent" && (
        <div className="mt-3 space-y-3">
          {alertError ? (
            <p role="alert" className="rounded-xl bg-white p-3 text-sm font-medium text-rani-800">
              Could not reach Rangritii&apos;s server ({alertError}). Use the buttons below right now.
            </p>
          ) : (
            <p className="rounded-xl bg-white p-3 text-sm font-medium text-leaf-700">
              Rangritii team has been alerted{loc ? " with your location" : ""}.
            </p>
          )}
          {!loc && (
            <p className="text-sm text-ink-700">
              Location was not available — allow location for this site to include it.
            </p>
          )}

          <a href="tel:112" className={`${big} bg-red-600 text-white`}>
            <Phone className="h-5 w-5" /> Call 112 (Police / Emergency)
          </a>
          {adminWhatsapp && (
            <a href={waLink(adminWhatsapp)} target="_blank" rel="noopener noreferrer" className={`${big} bg-[#25d366] text-white`}>
              <MessageCircle className="h-5 w-5" /> Send location to Rangritii
            </a>
          )}
          {trusted ? (
            <a href={waLink(trusted)} target="_blank" rel="noopener noreferrer" className={`${big} border-2 border-[#25d366] bg-white text-[#1da851]`}>
              <UserRound className="h-5 w-5" /> Send location to my trusted contact
            </a>
          ) : (
            <p className="text-sm text-ink-700">Add a trusted contact below so you can alert family too.</p>
          )}
          <button onClick={() => setStage("idle")} className="w-full text-sm font-medium text-ink-500 underline">
            I&apos;m safe now — close
          </button>
        </div>
      )}

      {/* trusted contact — saved only on this phone */}
      <div className="mt-4 border-t border-rani-200 pt-3 text-sm text-ink-700">
        {!editTrusted ? (
          <p className="flex flex-wrap items-center gap-2">
            <UserRound className="h-4 w-4" />
            Trusted contact: <strong>{trusted || "not set"}</strong>
            <button onClick={() => setEditTrusted(true)} className="font-medium text-rani-700 underline">
              {trusted ? "Change" : "Add"}
            </button>
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={trustedDraft}
              onChange={(e) => setTrustedDraft(e.target.value)}
              type="tel"
              inputMode="tel"
              placeholder="Family member's WhatsApp number"
              className="w-60 rounded-full border border-cream-300 bg-white px-4 py-2 text-[15px] outline-none focus:border-rani-400"
            />
            <button onClick={saveTrusted} className="rounded-full bg-rani-700 px-4 py-2 font-semibold text-white">
              Save
            </button>
            <span className="w-full text-xs text-ink-500">Saved only on this phone.</span>
          </div>
        )}
      </div>
    </div>
  );
}
