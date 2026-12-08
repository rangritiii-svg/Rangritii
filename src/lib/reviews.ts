import "server-only";
import { isSupabaseConfigured } from "./config";
import { createClient } from "./supabase/server";

/* Reviews (customer ↔ artist), "booking complete" and the artist panic alert.
   All writes go through checked SQL functions in supabase/reviews-panic.sql.
   Demo mode (no database) shows nothing and refuses writes. */

export type Review = {
  id: string;
  bookingId: string;
  artistId: string;
  authorRole: "customer" | "artist";
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export type PanicAlert = {
  id: string;
  artistName: string;
  artistPhone: string;
  bookingNumber: string;
  customerAddress: string;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  createdAt: string;
  resolvedAt: string | null;
};

type ReviewRow = {
  id: string;
  booking_id: string;
  artist_id: string;
  author_role: string;
  author_name: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
};

function mapReview(r: ReviewRow): Review {
  return {
    id: r.id,
    bookingId: r.booking_id,
    artistId: r.artist_id,
    authorRole: r.author_role === "artist" ? "artist" : "customer",
    authorName: r.author_name ?? "",
    rating: Number(r.rating),
    comment: r.comment ?? "",
    createdAt: r.created_at,
  };
}

const NEEDS_DB = "This needs the database to be connected.";

/** Public: customers' reviews of one artist, newest first. */
export async function getArtistReviews(artistId: string): Promise<Review[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("booking_reviews")
    .select("*")
    .eq("artist_id", artistId)
    .eq("author_role", "customer")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return []; // table not created yet → just show no reviews
  return (data as ReviewRow[]).map(mapReview);
}

/** Booking ids the logged-in user has already reviewed, per side. */
export async function getMyReviewedBookingIds(): Promise<{ asCustomer: Set<string>; asArtist: Set<string> }> {
  const empty = { asCustomer: new Set<string>(), asArtist: new Set<string>() };
  if (!isSupabaseConfigured()) return empty;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty;
  const { data, error } = await supabase
    .from("booking_reviews")
    .select("booking_id, author_role")
    .eq("author_user_id", user.id);
  if (error || !data) return empty;
  for (const r of data as { booking_id: string; author_role: string }[]) {
    (r.author_role === "artist" ? empty.asArtist : empty.asCustomer).add(r.booking_id);
  }
  return empty;
}

/** Admin: the latest reviews from both sides. */
export async function getAllReviews(limit = 30): Promise<Review[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("booking_reviews")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data as ReviewRow[]).map(mapReview);
}

export function averageRating(reviews: Review[]): number | null {
  if (reviews.length === 0) return null;
  return Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10;
}

function checkReview(rating: number, comment: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Please choose 1 to 5 stars.");
  if (comment.length > 500) throw new Error("Please keep the review under 500 characters.");
}

export async function submitCustomerReview(bookingId: string, rating: number, comment: string): Promise<void> {
  checkReview(rating, comment);
  if (!isSupabaseConfigured()) throw new Error(NEEDS_DB);
  const supabase = await createClient();
  const { error } = await supabase.rpc("customer_review", {
    p_booking_id: bookingId,
    p_rating: rating,
    p_comment: comment.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function submitArtistReview(bookingId: string, rating: number, comment: string): Promise<void> {
  checkReview(rating, comment);
  if (!isSupabaseConfigured()) throw new Error(NEEDS_DB);
  const supabase = await createClient();
  const { error } = await supabase.rpc("artist_review", {
    p_booking_id: bookingId,
    p_rating: rating,
    p_comment: comment.trim(),
  });
  if (error) throw new Error(error.message);
}

/** Artist: the mehandi is done → confirmed booking becomes completed. */
export async function artistMarkComplete(bookingId: string): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error(NEEDS_DB);
  const supabase = await createClient();
  const { error } = await supabase.rpc("artist_mark_complete", { p_booking_id: bookingId });
  if (error) throw new Error(error.message);
}

/* ── Panic button ─────────────────────────────────────────────────── */

export async function raisePanicAlert(
  bookingId: string | null,
  lat: number | null,
  lng: number | null,
  accuracy: number | null
): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error(NEEDS_DB);
  const ok = (n: number | null) => (n !== null && Number.isFinite(n) ? n : null);
  const supabase = await createClient();
  const { error } = await supabase.rpc("artist_panic", {
    p_booking_id: bookingId,
    p_lat: ok(lat),
    p_lng: ok(lng),
    p_accuracy: ok(accuracy),
  });
  if (error) throw new Error(error.message);
}

/** Admin: open alerts first, then the most recent resolved ones. */
export async function getPanicAlerts(): Promise<PanicAlert[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("panic_alerts")
    .select("*")
    .order("resolved_at", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    artistName: String(r.artist_name ?? ""),
    artistPhone: String(r.artist_phone ?? ""),
    bookingNumber: String(r.booking_number ?? ""),
    customerAddress: String(r.customer_address ?? ""),
    lat: r.lat === null || r.lat === undefined ? null : Number(r.lat),
    lng: r.lng === null || r.lng === undefined ? null : Number(r.lng),
    accuracyM: r.accuracy_m === null || r.accuracy_m === undefined ? null : Number(r.accuracy_m),
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));
}

export async function resolvePanicAlert(id: string): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error(NEEDS_DB);
  const supabase = await createClient();
  const { error } = await supabase
    .from("panic_alerts")
    .update({ resolved_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}
