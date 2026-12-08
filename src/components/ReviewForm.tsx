"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { artistReviewAction, customerReviewAction } from "@/app/(store)/account/actions";

/** Star rating + short comment, shown on a completed booking until it is reviewed. */
export function ReviewForm({
  bookingId,
  role,
  aboutName,
}: {
  bookingId: string;
  role: "customer" | "artist";
  aboutName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return <p className="mt-3 text-sm font-medium text-leaf-700">Thank you — your review is saved.</p>;
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-marigold-300 bg-marigold-50 px-4 py-2 text-sm font-semibold text-marigold-900"
      >
        <Star className="h-4 w-4" /> {role === "customer" ? `Rate ${aboutName}` : `Rate customer ${aboutName}`}
      </button>
    );
  }

  function submit() {
    setError("");
    startTransition(async () => {
      const action = role === "customer" ? customerReviewAction : artistReviewAction;
      const r = await action(bookingId, rating, comment);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setDone(true);
      router.refresh();
    });
  }

  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-cream-300 bg-cream-100 p-4">
      <p className="text-[15px] font-semibold text-ink-900">
        {role === "customer" ? `How was ${aboutName}?` : `How was your experience with ${aboutName}?`}
      </p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => setRating(n)}
            className="p-1"
          >
            <Star
              className={`h-7 w-7 ${n <= rating ? "fill-marigold-400 text-marigold-500" : "text-ink-300"}`}
            />
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 500))}
        rows={3}
        placeholder={
          role === "customer"
            ? "Tell others about the design, timing and behaviour (optional)"
            : "Was the customer polite, on time and safe to work with? (optional)"
        }
        className="w-full rounded-xl border border-cream-300 bg-white px-4 py-2.5 text-[15px] outline-none focus:border-rani-400"
      />
      <p className="text-xs text-ink-500">
        {role === "customer"
          ? "Your first name and review will show on the artist's public profile."
          : "Only the Rangritii team sees this. It helps keep artists safe."}
      </p>
      <div className="flex gap-2">
        <button
          onClick={submit}
          disabled={pending || rating === 0}
          className="rounded-full bg-rani-700 px-5 py-2.5 text-[15px] font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : "Submit review"}
        </button>
        <button
          onClick={() => setOpen(false)}
          className="rounded-full border border-cream-300 bg-white px-4 py-2.5 text-[15px] font-semibold text-ink-700"
        >
          Later
        </button>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-rani-700">{error}</p>}
    </div>
  );
}
