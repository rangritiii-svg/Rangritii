import { MessageCircle, Phone, Users } from "lucide-react";

/** Bulk bookings (weddings, sangeet, Karva Chauth, Teej, corporate and society events)
 *  go straight to the Rangritii team on call or WhatsApp. */
export const BULK_BOOKING_PHONE = "9057897899";

const WHATSAPP_TEXT =
  "Hi Rangritii! I want a bulk mehandi booking.\n" +
  "Event: \n" +
  "Date: \n" +
  "City / area: \n" +
  "Number of people: ";

export function BulkBookingCard({ className = "" }: { className?: string }) {
  const wa = `https://wa.me/91${BULK_BOOKING_PHONE}?text=${encodeURIComponent(WHATSAPP_TEXT)}`;
  return (
    <section
      aria-labelledby="bulk-booking-title"
      className={`rounded-[28px] border-2 border-marigold-300 bg-marigold-50 p-5 sm:p-8 ${className}`}
    >
      <div className="sm:flex sm:items-center sm:justify-between sm:gap-8">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-semibold text-marigold-800">
            <Users className="h-4 w-4" /> Bulk booking
          </p>
          <h2 id="bulk-booking-title" className="mt-3 font-display text-[24px] leading-tight text-ink-900 sm:text-3xl">
            Mehandi for a big group?
          </h2>
          <p className="mt-2 max-w-lg text-[16px] text-ink-700">
            Weddings, sangeet, Karva Chauth, Teej, kitty parties, society and office events. Tell us the date and
            how many people, and we&apos;ll arrange several artists at one price.
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:mt-0 sm:w-64 sm:shrink-0">
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-full bg-[#25d366] px-6 py-3.5 text-[16px] font-semibold text-white active:opacity-90"
          >
            <MessageCircle className="h-5 w-5" /> WhatsApp us
          </a>
          <a
            href={`tel:+91${BULK_BOOKING_PHONE}`}
            className="flex items-center justify-center gap-2 rounded-full border-2 border-rani-700 bg-white px-6 py-3 text-[16px] font-semibold text-rani-700 active:bg-rani-50"
          >
            <Phone className="h-5 w-5" /> Call {BULK_BOOKING_PHONE.replace(/(\d{5})(\d{5})/, "$1 $2")}
          </a>
        </div>
      </div>
    </section>
  );
}
