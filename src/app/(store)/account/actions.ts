"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/config";
import { parseArtistSelfFields } from "@/lib/artist-form";
import { getArtistByUserId, getPlatformSettings, updateArtist } from "@/lib/data";
import {
  artistRecordCash,
  artistRespond,
  artistSetAmount,
  artistSettlementUtr,
  getBookingsForArtist,
} from "@/lib/bookings";
import {
  artistMarkComplete,
  raisePanicAlert,
  submitArtistReview,
  submitCustomerReview,
} from "@/lib/reviews";

export type AuthResult = { ok: true; message?: string } | { ok: false; error: string };

export async function signIn(formData: FormData): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Accounts require the database to be connected." };
  }
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { ok: false, error: "Enter your email and password." };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: "Incorrect email or password." };
  revalidatePath("/account");
  return { ok: true };
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Accounts require the database to be connected." };
  }
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!fullName) return { ok: false, error: "Please enter your name." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  if (password.length < 8)
    return { ok: false, error: "Password must be at least 8 characters." };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/account");
  if (data.session) return { ok: true };
  return {
    ok: true,
    message: "Account created! Check your email to confirm, then log in.",
  };
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/account");
}

export type UpdateProfileResult = { ok: true } | { ok: false; error: string };

/** Guard: the logged-in user must be the artist who owns this booking. */
async function requireOwnBooking(bookingId: string) {
  if (!isSupabaseConfigured()) {
    // Demo mode has no artist login — these actions are admin/demo-tested only.
    throw new Error("Artist actions require the database to be connected.");
  }
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please log in again.");
  const artist = await getArtistByUserId(user.id);
  if (!artist) throw new Error("Artist profile not found.");
  const booking = (await getBookingsForArtist(artist.id)).find((b) => b.id === bookingId);
  if (!booking) {
    throw new Error("This booking doesn't belong to you.");
  }
  return booking;
}

type SimpleResult = { ok: true } | { ok: false; error: string };

function fail(e: unknown): SimpleResult {
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
}

/** Artist accepts or declines a new request (the customer pays the token after she accepts). */
export async function artistRespondAction(
  bookingId: string,
  accept: boolean,
  reason: string
): Promise<SimpleResult> {
  try {
    await requireOwnBooking(bookingId);
    await artistRespond(bookingId, accept, reason);
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Artist revises the total (e.g. extra guests added on the day). */
export async function artistSetAmountAction(
  bookingId: string,
  amount: number
): Promise<SimpleResult> {
  try {
    await requireOwnBooking(bookingId);
    await artistSetAmount(bookingId, amount);
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Artist records that the customer paid the balance in cash. */
export async function artistRecordCashAction(bookingId: string): Promise<SimpleResult> {
  try {
    await requireOwnBooking(bookingId);
    await artistRecordCash(bookingId);
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Artist submits the UTR of what they owe the admin (older bookings with commission). */
export async function artistCommissionUtrAction(
  bookingId: string,
  utr: string
): Promise<SimpleResult> {
  try {
    await requireOwnBooking(bookingId);
    await artistSettlementUtr(bookingId, utr);
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Artist: the mehandi is done — mark the confirmed booking complete. */
export async function artistMarkCompleteAction(bookingId: string): Promise<SimpleResult> {
  try {
    await requireOwnBooking(bookingId);
    await artistMarkComplete(bookingId);
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Artist rates the customer after a completed booking (seen by Rangritii admin only). */
export async function artistReviewAction(
  bookingId: string,
  rating: number,
  comment: string
): Promise<SimpleResult> {
  try {
    await requireOwnBooking(bookingId);
    await submitArtistReview(bookingId, rating, comment);
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Customer rates the artist after a completed booking (shown on her public profile). */
export async function customerReviewAction(
  bookingId: string,
  rating: number,
  comment: string
): Promise<SimpleResult> {
  try {
    // The database checks that this booking belongs to the logged-in customer.
    await submitCustomerReview(bookingId, rating, comment);
    revalidatePath("/account");
    revalidatePath("/artist/[slug]", "page");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Artist presses the panic button — alerts the Rangritii admin with her location. */
export async function artistPanicAction(
  bookingId: string | null,
  lat: number | null,
  lng: number | null,
  accuracy: number | null
): Promise<SimpleResult> {
  try {
    // No extra checks here on purpose: an alert must never be blocked.
    // The database only links the booking if it is hers.
    await raisePanicAlert(bookingId, lat, lng, accuracy);
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** An artist updating their own profile (never approval/slug/identity fields). */
export async function updateOwnArtistProfile(
  formData: FormData
): Promise<UpdateProfileResult> {
  try {
    if (!isSupabaseConfigured()) {
      return { ok: false, error: "Database not connected." };
    }
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Please log in again." };

    const artist = await getArtistByUserId(user.id);
    if (!artist) return { ok: false, error: "Artist profile not found." };

    const fields = parseArtistSelfFields(formData);
    await updateArtist(artist.id, fields);
    revalidatePath("/account");
    revalidatePath(`/artist/${artist.slug}`);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Something went wrong.",
    };
  }
}
