import Link from "next/link";
import { ArrowRight, CalendarDays, Clock, MapPin, Phone, ShieldAlert, Star, UserCheck, Users } from "lucide-react";
import { getArtists } from "@/lib/data";
import { formatDate, formatEventDate } from "@/lib/format";
import { getBookings } from "@/lib/bookings";
import { getAllReviews, getPanicAlerts } from "@/lib/reviews";
import { STATUS_LABEL } from "@/lib/types";
import { resolvePanicAction } from "../actions";

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return formatDate(iso);
}

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  awaiting_token: "bg-stain-50 text-stain-700",
  declined: "bg-rani-50 text-rani-800",
  pending: "bg-marigold-100 text-marigold-800",
  confirmed: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-rani-100 text-rani-800",
};

export default async function AdminDashboard() {
  const [artists, bookings, panicAlerts, reviews] = await Promise.all([
    getArtists({ includeUnapproved: true }),
    getBookings(),
    getPanicAlerts(),
    getAllReviews(10),
  ]);
  const openAlerts = panicAlerts.filter((a) => !a.resolvedAt);

  const pendingApprovals = artists.filter((a) => !a.isApproved);
  const tokenChecks = bookings.filter((b) => b.status === "awaiting_token" && b.tokenStatus === "claimed");
  const refunds = bookings.filter((b) => b.tokenStatus === "refund_due");

  const stats = [
    { label: "Total artists", value: String(artists.length), icon: Users },
    {
      label: "Pending approvals",
      value: String(pendingApprovals.length),
      icon: UserCheck,
      href: "/admin/artists",
      highlight: pendingApprovals.length > 0,
    },
    {
      label: "Token UTRs to check",
      value: String(tokenChecks.length),
      icon: Clock,
      href: "/admin/bookings",
      highlight: tokenChecks.length > 0,
    },
    {
      label: "Refunds to send",
      value: String(refunds.length),
      icon: CalendarDays,
      href: "/admin/bookings",
      highlight: refunds.length > 0,
    },
  ];

  return (
    <div>
      <h1 className="font-display text-3xl font-semibold text-ink-900">Dashboard</h1>

      {openAlerts.length > 0 && (
        <section className="mt-6 rounded-3xl border-2 border-red-500 bg-red-50 p-5" aria-live="polite">
          <h2 className="flex items-center gap-2 text-xl font-bold text-red-800">
            <ShieldAlert className="h-6 w-6" /> Artist panic alert{openAlerts.length > 1 ? `s (${openAlerts.length})` : ""}
          </h2>
          <p className="mt-1 text-sm text-red-900">Call the artist right away. If she does not answer, call 112.</p>
          <ul className="mt-4 space-y-3">
            {openAlerts.map((a) => {
              const digits = a.artistPhone.replace(/\D/g, "");
              return (
                <li key={a.id} className="rounded-2xl bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-lg font-bold text-ink-900">{a.artistName}</p>
                    <span className="text-sm font-semibold text-red-700">{timeAgo(a.createdAt)}</span>
                  </div>
                  {a.bookingNumber && (
                    <p className="text-sm text-ink-700">
                      Booking {a.bookingNumber}
                      {a.customerAddress ? ` — ${a.customerAddress}` : ""}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {digits && (
                      <a
                        href={`tel:+${digits.length === 10 ? `91${digits}` : digits}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white"
                      >
                        <Phone className="h-4 w-4" /> Call {a.artistName.split(" ")[0]}
                      </a>
                    )}
                    {a.lat !== null && a.lng !== null && (
                      <a
                        href={`https://maps.google.com/?q=${a.lat},${a.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-cream-300 px-4 py-2 text-sm font-bold text-ink-700"
                      >
                        <MapPin className="h-4 w-4" /> Open location
                        {a.accuracyM !== null ? ` (±${Math.round(a.accuracyM)} m)` : ""}
                      </a>
                    )}
                    <form action={resolvePanicAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="rounded-full border border-leaf-700 px-4 py-2 text-sm font-bold text-leaf-700">
                        She is safe — resolve
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, href, highlight }) => {
          const card = (
            <div
              className={`rounded-3xl border bg-white p-5 ${
                highlight ? "border-marigold-300 ring-2 ring-marigold-200" : "border-cream-300"
              }`}
            >
              <span className="inline-flex rounded-xl bg-rani-50 p-2.5 text-rani-700">
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-3 text-2xl font-bold text-ink-900">{value}</p>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                {label}
              </p>
            </div>
          );
          return href ? (
            <Link key={label} href={href}>{card}</Link>
          ) : (
            <div key={label}>{card}</div>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold text-ink-900">Recent bookings</h2>
        <Link
          href="/admin/bookings"
          className="inline-flex items-center gap-1 text-sm font-semibold text-rani-700 hover:underline"
        >
          All bookings <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-4 overflow-x-auto rounded-3xl border border-cream-300 bg-white">
        <table className="w-full min-w-160 text-left text-sm">
          <thead>
            <tr className="border-b border-cream-200 text-xs uppercase tracking-wider text-ink-500">
              <th className="px-5 py-3.5">Booking</th>
              <th className="px-5 py-3.5">Customer</th>
              <th className="px-5 py-3.5">Artist</th>
              <th className="px-5 py-3.5">Event date</th>
              <th className="px-5 py-3.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {bookings.slice(0, 6).map((b) => (
              <tr key={b.id} className="border-b border-cream-100 last:border-0">
                <td className="px-5 py-3.5">
                  <p className="font-bold text-ink-900">{b.bookingNumber}</p>
                  <p className="text-xs text-ink-500">{formatDate(b.createdAt)}</p>
                </td>
                <td className="px-5 py-3.5 text-ink-700">{b.customerName}</td>
                <td className="px-5 py-3.5 text-ink-700">{b.artistName}</td>
                <td className="px-5 py-3.5 text-ink-500">{formatEventDate(b.eventDate)}</td>
                <td className="px-5 py-3.5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                      STATUS_STYLES[b.status] ?? "bg-cream-200 text-ink-700"
                    }`}
                  >
                    {STATUS_LABEL[b.status]}
                  </span>
                </td>
              </tr>
            ))}
            {bookings.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-ink-500">
                  No bookings yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 font-display text-xl font-semibold text-ink-900">Latest reviews</h2>
      <p className="text-sm text-ink-500">
        Customer reviews are public on the artist&apos;s profile. Artist reviews of customers are seen only here.
      </p>
      {reviews.length === 0 ? (
        <p className="mt-3 rounded-3xl border border-dashed border-cream-300 bg-white px-5 py-8 text-center text-ink-500">
          No reviews yet.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-cream-200 rounded-3xl border border-cream-300 bg-white">
          {reviews.map((r) => (
            <li key={r.id} className="px-5 py-3.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-0.5 font-bold text-ink-900">
                  <Star className="h-4 w-4 fill-marigold-400 text-marigold-500" /> {r.rating}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.authorRole === "artist" ? "bg-rani-50 text-rani-800" : "bg-leaf-50 text-leaf-700"}`}>
                  {r.authorRole === "artist" ? "Artist → customer" : "Customer → artist"}
                </span>
                <span className="text-ink-700">by {r.authorName || "—"}</span>
                <span className="ml-auto text-xs text-ink-500">{formatDate(r.createdAt)}</span>
              </div>
              {r.comment && <p className="mt-1 text-ink-700">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}

      {panicAlerts.some((a) => a.resolvedAt) && (
        <>
          <h2 className="mt-8 font-display text-xl font-semibold text-ink-900">Past panic alerts</h2>
          <ul className="mt-3 divide-y divide-cream-200 rounded-3xl border border-cream-300 bg-white">
            {panicAlerts
              .filter((a) => a.resolvedAt)
              .map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm text-ink-700">
                  <span>
                    <strong>{a.artistName}</strong>
                    {a.bookingNumber ? ` — ${a.bookingNumber}` : ""}
                  </span>
                  <span className="text-ink-500">
                    {formatDate(a.createdAt)} · resolved
                  </span>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  );
}
