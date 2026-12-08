-- Reviews (customer ↔ artist), "booking complete" by the artist, and the artist panic button.
-- Run once in Supabase → SQL Editor, after token-flow-v3.sql. Safe to run again.

-- ── 1. Artist marks a confirmed booking as done ──────────────────
-- Allowed from the event day onwards. Payment of the balance carries on as before
-- (the customer can still pay on /pay, or the artist records cash).
create or replace function public.artist_mark_complete(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
begin
  v_b := public.artist_own_booking(p_booking_id);
  if v_b.status <> 'confirmed' then
    raise exception 'Only a confirmed booking can be marked complete';
  end if;
  if v_b.event_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'You can mark the booking complete on or after the event day';
  end if;
  perform set_config('rangritii.trusted', 'on', true);
  update public.bookings set status = 'completed' where id = v_b.id;
end;
$$;
revoke all on function public.artist_mark_complete(uuid) from public;
grant execute on function public.artist_mark_complete(uuid) to authenticated;

-- ── 2. Reviews ───────────────────────────────────────────────────
-- One review per side per completed booking.
--  author_role = 'customer' → the customer rates the artist (public, shown on her profile)
--  author_role = 'artist'   → the artist rates the customer (admin only)
create table if not exists public.booking_reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  author_role text not null check (author_role in ('customer', 'artist')),
  author_user_id uuid not null default auth.uid(),
  author_name text not null default '',
  rating int not null check (rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (booking_id, author_role)
);
create index if not exists booking_reviews_artist_idx on public.booking_reviews (artist_id, created_at desc);

alter table public.booking_reviews enable row level security;

drop policy if exists "reviews_public_customer" on public.booking_reviews;
create policy "reviews_public_customer" on public.booking_reviews
  for select using (author_role = 'customer');

drop policy if exists "reviews_own_or_admin" on public.booking_reviews;
create policy "reviews_own_or_admin" on public.booking_reviews
  for select using (author_user_id = auth.uid() or public.is_admin());

drop policy if exists "reviews_admin_delete" on public.booking_reviews;
create policy "reviews_admin_delete" on public.booking_reviews
  for delete using (public.is_admin());
-- No insert/update policy: reviews are written only through the functions below.

-- Customer reviews the artist (must be the logged-in customer who made the booking).
create or replace function public.customer_review(p_booking_id uuid, p_rating int, p_comment text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking_id and user_id = auth.uid();
  if not found then
    raise exception 'This booking does not belong to you';
  end if;
  if v_b.status <> 'completed' then
    raise exception 'You can review once the booking is complete';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Please choose 1 to 5 stars';
  end if;
  insert into public.booking_reviews (booking_id, artist_id, author_role, author_user_id, author_name, rating, comment)
  values (
    v_b.id, v_b.artist_id, 'customer', auth.uid(),
    split_part(trim(v_b.customer_name), ' ', 1),
    p_rating, left(trim(coalesce(p_comment, '')), 500)
  );
exception
  when unique_violation then
    raise exception 'You have already reviewed this booking';
end;
$$;
revoke all on function public.customer_review(uuid, int, text) from public;
grant execute on function public.customer_review(uuid, int, text) to authenticated;

-- Artist reviews the customer (visible to Rangritii admin only).
create or replace function public.artist_review(p_booking_id uuid, p_rating int, p_comment text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
begin
  v_b := public.artist_own_booking(p_booking_id);
  if v_b.status <> 'completed' then
    raise exception 'You can review once the booking is complete';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Please choose 1 to 5 stars';
  end if;
  insert into public.booking_reviews (booking_id, artist_id, author_role, author_user_id, author_name, rating, comment)
  values (
    v_b.id, v_b.artist_id, 'artist', auth.uid(),
    coalesce((select name from public.artists where id = v_b.artist_id), ''),
    p_rating, left(trim(coalesce(p_comment, '')), 500)
  );
exception
  when unique_violation then
    raise exception 'You have already reviewed this customer';
end;
$$;
revoke all on function public.artist_review(uuid, int, text) from public;
grant execute on function public.artist_review(uuid, int, text) to authenticated;

-- ── 3. Panic button ──────────────────────────────────────────────
create table if not exists public.panic_alerts (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  artist_name text not null default '',
  artist_phone text not null default '',
  booking_id uuid references public.bookings(id) on delete set null,
  booking_number text not null default '',
  customer_address text not null default '',
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists panic_alerts_open_idx on public.panic_alerts (resolved_at, created_at desc);

alter table public.panic_alerts enable row level security;

drop policy if exists "panic_admin_select" on public.panic_alerts;
create policy "panic_admin_select" on public.panic_alerts
  for select using (public.is_admin());

drop policy if exists "panic_admin_update" on public.panic_alerts;
create policy "panic_admin_update" on public.panic_alerts
  for update using (public.is_admin());

-- Artist raises an alert. The booking (if given) must be hers; its address is copied
-- in so the admin sees where she is even without GPS.
create or replace function public.artist_panic(
  p_booking_id uuid, p_lat double precision, p_lng double precision, p_accuracy double precision
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_artist public.artists;
  v_b public.bookings;
  v_id uuid;
begin
  select * into v_artist from public.artists where user_id = auth.uid() limit 1;
  if not found then
    raise exception 'Artist profile not found';
  end if;
  if p_booking_id is not null then
    select * into v_b from public.bookings where id = p_booking_id and artist_id = v_artist.id;
  end if;
  insert into public.panic_alerts (
    artist_id, artist_name, artist_phone, booking_id, booking_number, customer_address,
    lat, lng, accuracy_m
  ) values (
    v_artist.id, v_artist.name, coalesce(v_artist.whatsapp, ''),
    v_b.id, coalesce(v_b.booking_number, ''),
    case when v_b.id is not null then trim(both ', ' from coalesce(v_b.address, '') || ', ' || coalesce(v_b.city, '')) else '' end,
    p_lat, p_lng, p_accuracy
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.artist_panic(uuid, double precision, double precision, double precision) from public;
grant execute on function public.artist_panic(uuid, double precision, double precision, double precision) to authenticated;
