-- ============================================================
-- Rangritii — v4: THE ARTIST ACCEPTS FIRST, THEN THE TOKEN
-- Run this ONCE in Supabase → SQL Editor, after token-flow-v3.sql.
-- Safe to re-run. No table changes — only these four functions.
--
-- New booking flow
--   1. Customer picks packages + date → the booking is created as `pending`
--      and goes to the artist straight away (sent_to_artist_at = now()).
--   2. Artist accepts → `awaiting_token` (contacts stay hidden), or declines
--      → `declined`. No answer within response_hours → auto-declined.
--      Nothing has been paid yet, so there is nothing to refund.
--   3. Customer pays the token on Rangritii's UPI QR + submits the UTR
--      (claim_token — unchanged).
--   4. Admin verifies the token → `confirmed`, contacts unlock (done by the app).
--      Token not paid within response_hours of accepting → auto-cancelled.
--   5. The balance after the mehandi — unchanged.
--
-- Bookings made before this file: one still `awaiting_token` that the artist
-- never saw goes to her as a new `pending` request when its token is verified.
-- ============================================================

-- ── 1. Booking creation: straight to the artist ──────────────────
create or replace function public.place_booking(p_artist_id uuid, p_details jsonb, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_artist record;
  v_settings record;
  v_booking_number text;
  v_event_date date;
  v_items jsonb := '[]'::jsonb;
  v_line jsonb;
  v_pkg jsonb;
  v_qty int;
  v_total numeric(10,2) := 0;
  v_token numeric(10,2);
begin
  select id, name, packages into v_artist
    from public.artists
    where id = p_artist_id and is_approved and is_active;
  if not found then
    raise exception 'This artist is not available for booking right now';
  end if;

  v_event_date := (p_details ->> 'event_date')::date;
  if v_event_date is null or v_event_date < current_date then
    raise exception 'Event date cannot be in the past';
  end if;

  -- Prices always come from the artist's saved packages, never from the browser.
  for v_line in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_qty := greatest(0, least(50, coalesce((v_line ->> 'qty')::int, 0)));
    continue when v_qty = 0;
    select p into v_pkg
      from jsonb_array_elements(v_artist.packages) p
      where p ->> 'id' = v_line ->> 'package_id';
    if v_pkg is null then
      raise exception 'One of the chosen packages is no longer offered — please refresh';
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'package_id', v_pkg ->> 'id',
      'name', v_pkg ->> 'name',
      'price', (v_pkg ->> 'price')::numeric,
      'qty', v_qty
    ));
    v_total := v_total + (v_pkg ->> 'price')::numeric * v_qty;
  end loop;

  if jsonb_array_length(v_artist.packages) > 0 and jsonb_array_length(v_items) = 0 then
    raise exception 'Please choose at least one package';
  end if;

  select token_amount, commission_percent into v_settings from public.platform_settings where id = 1;
  v_token := coalesce(v_settings.token_amount, 500);
  if v_total > 0 then v_token := least(v_token, v_total); end if;

  v_booking_number := 'RB-' || upper(substr(md5(gen_random_uuid()::text), 1, 8));

  perform set_config('rangritii.trusted', 'on', true);
  insert into public.bookings (
    booking_number, artist_id, artist_name, customer_name, phone, email,
    address, city, event_date, event_type, notes, status, user_id,
    items, amount, commission_amount, token_amount, token_status, sent_to_artist_at
  ) values (
    v_booking_number, v_artist.id, v_artist.name,
    left(p_details ->> 'customer_name', 120),
    left(p_details ->> 'phone', 15),
    left(coalesce(p_details ->> 'email', ''), 200),
    left(p_details ->> 'address', 500),
    left(p_details ->> 'city', 100),
    v_event_date,
    left(p_details ->> 'event_type', 60),
    left(coalesce(p_details ->> 'notes', ''), 1000),
    'pending',  -- goes to the artist straight away; the token is paid after she accepts
    auth.uid(),
    v_items,
    nullif(v_total, 0),
    case when v_total > 0 then round(v_total * coalesce(v_settings.commission_percent, 10) / 100) end,
    v_token,
    case when v_token > 0 then 'unpaid' else 'verified' end,
    now()
  );

  return jsonb_build_object(
    'booking_number', v_booking_number,
    'artist_name', v_artist.name,
    'total', v_total,
    'token', v_token
  );
end;
$$;

revoke all on function public.place_booking(uuid, jsonb, jsonb) from public;
grant execute on function public.place_booking(uuid, jsonb, jsonb) to anon, authenticated;

-- ── 2. Artist answers: accept → customer pays the token ─────────
create or replace function public.artist_respond(p_booking_id uuid, p_accept boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
begin
  perform public.expire_stale_bookings();
  v_b := public.artist_own_booking(p_booking_id);
  if v_b.status <> 'pending' then
    raise exception 'This request has already been answered or has expired';
  end if;
  perform set_config('rangritii.trusted', 'on', true);
  if p_accept and v_b.token_amount > 0 and v_b.token_status <> 'verified' then
    -- She said yes: now the customer pays the token (contacts stay hidden until then).
    update public.bookings set status = 'awaiting_token', responded_at = now() where id = v_b.id;
  elsif p_accept then
    update public.bookings set status = 'confirmed', responded_at = now() where id = v_b.id;
    -- Token already covers the whole total → nothing left to pay; start settlement.
    if v_b.amount is not null and v_b.token_status = 'verified' and v_b.amount <= v_b.token_amount then
      v_b.payment_status := 'verified';
      v_b.payment_method := '';
      update public.bookings
        set payment_status = 'verified',
            settlement_status = public.settlement_after_payment(v_b)
        where id = v_b.id;
    end if;
  else
    update public.bookings
      set status = 'declined', responded_at = now(),
          decline_reason = left(coalesce(nullif(trim(p_reason), ''), 'The artist is not available on this date'), 300),
          token_status = case when token_status = 'verified' and token_amount > 0 then 'refund_due' else token_status end
      where id = v_b.id;
  end if;
end;
$$;
revoke all on function public.artist_respond(uuid, boolean, text) from public;
grant execute on function public.artist_respond(uuid, boolean, text) to authenticated;

-- The artist may also revise the total while waiting for the token.
create or replace function public.artist_set_amount(p_booking_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
  v_pct numeric;
begin
  v_b := public.artist_own_booking(p_booking_id);
  if v_b.status not in ('pending', 'awaiting_token', 'confirmed', 'completed') then
    raise exception 'The amount can only be changed on an open booking';
  end if;
  if v_b.payment_status <> 'unpaid' then
    raise exception 'The total is locked once the customer has paid the balance';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount < v_b.token_amount then
    raise exception 'The total cannot be less than the token already paid';
  end if;
  select commission_percent into v_pct from public.platform_settings where id = 1;
  perform set_config('rangritii.trusted', 'on', true);
  update public.bookings
    set amount = p_amount, commission_amount = round(p_amount * coalesce(v_pct, 10) / 100)
    where id = v_b.id;
end;
$$;
revoke all on function public.artist_set_amount(uuid, numeric) from public;
grant execute on function public.artist_set_amount(uuid, numeric) to authenticated;

-- ── 3. Auto-expiry: unanswered requests + unpaid tokens ──────────
create or replace function public.expire_stale_bookings()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hours int;
  v_count int;
  v_more int;
begin
  select coalesce(response_hours, 24) into v_hours from public.platform_settings where id = 1;
  perform set_config('rangritii.trusted', 'on', true);

  -- The artist never answered → declined. Nothing was paid on new bookings;
  -- older token-first bookings still get their token marked for refund.
  update public.bookings
    set status = 'declined',
        decline_reason = 'The artist did not respond within ' || v_hours || ' hours',
        responded_at = now(),
        token_status = case when token_status = 'verified' and token_amount > 0 then 'refund_due' else token_status end
    where status = 'pending'
      and sent_to_artist_at is not null
      and sent_to_artist_at < now() - make_interval(hours => v_hours);
  get diagnostics v_count = row_count;

  -- The artist accepted but the customer never paid the token → cancelled.
  -- (A token UTR that was submitted is left for the admin to check.)
  update public.bookings
    set status = 'cancelled',
        decline_reason = 'The token was not paid within ' || v_hours || ' hours of the artist accepting'
    where status = 'awaiting_token'
      and token_status = 'unpaid'
      and responded_at is not null
      and responded_at < now() - make_interval(hours => v_hours);
  get diagnostics v_more = row_count;

  return v_count + v_more;
end;
$$;
revoke all on function public.expire_stale_bookings() from public;
grant execute on function public.expire_stale_bookings() to anon, authenticated;
