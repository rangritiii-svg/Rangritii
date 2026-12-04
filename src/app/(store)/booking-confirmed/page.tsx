import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { SITE } from "@/lib/config";
import { formatINR } from "@/lib/format";

export const metadata: Metadata = { title: "Booking Requested" };

export default async function BookingConfirmedPage({
  searchParams,
}: {
  searchParams: Promise<{ number?: string; artist?: string; token?: string }>;
}) {
  const params = await searchParams;
  const bookingNumber = params.number ?? "";
  const artistName = params.artist ?? "";
  const token = Math.max(0, Number(params.token ?? 0) || 0);

  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center">
      <CheckCircle2 className="mx-auto h-16 w-16 text-green-600" />
      <h1 className="mt-6 font-display text-4xl font-semibold text-ink-900">
        Booking request sent! 🎉
      </h1>
      <p className="mt-3 text-ink-500">
        {artistName ? `${artistName} has received your request.` : "The artist has received your request."}{" "}
        She&apos;ll accept or decline soon. {token > 0 ? "Nothing to pay until she accepts." : ""}
      </p>

      <div className="mt-8 rounded-3xl border border-cream-300 bg-white p-6">
        <dl className="space-y-3 text-sm">
          {bookingNumber && (
            <div className="flex justify-between">
              <dt className="text-ink-500">Booking number</dt>
              <dd className="font-bold text-ink-900">{bookingNumber}</dd>
            </div>
          )}
          {artistName && (
            <div className="flex justify-between">
              <dt className="text-ink-500">Artist</dt>
              <dd className="font-semibold text-ink-900">{artistName}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-ink-500">Payment</dt>
            <dd className="text-right font-semibold text-ink-900">
              {token > 0 ? `${formatINR(token)} token once she accepts, the rest after the service` : "After the service — UPI or cash"}
            </dd>
          </div>
        </dl>
        <p className="mt-5 flex items-start gap-2 rounded-xl bg-cream-100 px-4 py-3 text-left text-xs leading-relaxed text-ink-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            The artist&apos;s phone and WhatsApp unlock once she confirms this
            request — you&apos;ll see them in <strong>My Bookings</strong> and on the
            payment page. Save your booking number, and for anything urgent
            WhatsApp us at {SITE.phone}.
          </span>
        </p>
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {bookingNumber && (
          <Link
            href={`/pay?number=${encodeURIComponent(bookingNumber)}`}
            className="inline-flex items-center gap-2 rounded-full border-2 border-rani-700 px-7 py-3.5 text-sm font-bold text-rani-700 hover:bg-rani-50"
          >
            Check status & pay
          </Link>
        )}
        <Link
          href="/artists"
          className="inline-flex items-center gap-2 rounded-full bg-rani-700 px-7 py-3.5 text-sm font-bold text-white hover:bg-rani-800"
        >
          Browse More Artists <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
