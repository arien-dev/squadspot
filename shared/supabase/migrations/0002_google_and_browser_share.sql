-- SquadSpot – Google sign-in profile names + one-time browser location share.
--
-- Run after 0001_init.sql in the Supabase SQL Editor. The migration is
-- idempotent and can be run again without breaking data.
--
-- Changes:
--   1. handle_new_user() also reads the full name from Google metadata
--      (full_name / name) before falling back to the e-mail local part.
--   2. locations.shared_once marks a location that was shared once from the
--      web browser instead of continuous app tracking.
--   3. publish_location() clears shared_once on the next regular app update.
--   4. share_location_once() publishes one location fix from the browser.

-- ---------------------------------------------------------------------------
-- 1. Profile bootstrap: Google full name support
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_email text := coalesce(new.email, '');
begin
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if v_name = '' then
    v_name := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  end if;
  if v_name = '' then
    v_name := btrim(coalesce(new.raw_user_meta_data ->> 'name', ''));
  end if;
  if v_name = '' then
    v_name := btrim(split_part(v_email, '@', 1));
  end if;
  if v_name = '' then
    v_name := 'Unbekannt';
  end if;
  v_name := left(v_name, 60);
  insert into public.profiles (id, display_name, initials, email)
  values (new.id, v_name, public.compute_initials(v_name), left(v_email, 254))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. places: one-time browser share flag
-- ---------------------------------------------------------------------------

alter table public.locations
  add column if not exists shared_once boolean not null default false;

-- ---------------------------------------------------------------------------
-- 3. publish_location(): regular app updates clear the one-time flag
-- ---------------------------------------------------------------------------

create or replace function public.publish_location(
  p_lat double precision,
  p_lng double precision,
  p_accuracy_meters double precision default 0,
  p_speed_mps double precision default null,
  p_heading double precision default null,
  p_battery_level double precision default 0,
  p_is_charging boolean default false
)
returns setof public.locations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_lat double precision := p_lat;
  v_lng double precision := p_lng;
  v_loc public.locations;
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Dein Profil konnte nicht geladen werden.' using errcode = 'P0001';
  end if;

  if v_profile.sharing_mode = 'paused'
     or (
       v_profile.sharing_mode = 'timed'
       and (v_profile.sharing_paused_until is null or v_profile.sharing_paused_until > now())
     )
     or coalesce(cardinality(v_profile.active_squad_ids), 0) = 0 then
    delete from public.locations where uid = v_uid;
    return;
  end if;

  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lng < -180 or p_lng > 180 then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;
  if p_accuracy_meters is not null and (p_accuracy_meters < 0 or p_accuracy_meters > 10000) then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;
  if p_speed_mps is not null and (p_speed_mps < 0 or p_speed_mps > 150) then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;
  if p_heading is not null and (p_heading < 0 or p_heading > 360) then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;
  if p_battery_level is not null and (p_battery_level < 0 or p_battery_level > 100) then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;

  if v_profile.sharing_precision = 'coarse' then
    v_lat := round(v_lat::numeric, 2)::double precision;
    v_lng := round(v_lng::numeric, 2)::double precision;
  end if;

  insert into public.locations (
    uid, lat, lng, accuracy_meters, speed_mps, heading, battery_level,
    is_charging, precision, sharing_mode, updated_at, expires_at, squad_ids,
    shared_once
  )
  values (
    v_uid, v_lat, v_lng, coalesce(p_accuracy_meters, 0), p_speed_mps, p_heading,
    coalesce(p_battery_level, 0), coalesce(p_is_charging, false),
    v_profile.sharing_precision, v_profile.sharing_mode, now(),
    now() + interval '24 hours', v_profile.active_squad_ids, false
  )
  on conflict (uid) do update set
    lat = excluded.lat,
    lng = excluded.lng,
    accuracy_meters = excluded.accuracy_meters,
    speed_mps = excluded.speed_mps,
    heading = excluded.heading,
    battery_level = excluded.battery_level,
    is_charging = excluded.is_charging,
    precision = excluded.precision,
    sharing_mode = excluded.sharing_mode,
    updated_at = excluded.updated_at,
    expires_at = excluded.expires_at,
    squad_ids = excluded.squad_ids,
    shared_once = false
  returning * into v_loc;

  return next v_loc;
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. share_location_once(): one location fix shared from the web browser
-- ---------------------------------------------------------------------------

drop function if exists public.share_location_once(double precision, double precision, double precision);

create or replace function public.share_location_once(
  p_lat double precision,
  p_lng double precision,
  p_accuracy_meters double precision default 0
)
returns setof public.locations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_lat double precision := p_lat;
  v_lng double precision := p_lng;
  v_loc public.locations;
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Dein Profil konnte nicht geladen werden.' using errcode = 'P0001';
  end if;

  if v_profile.sharing_mode = 'paused'
     or (
       v_profile.sharing_mode = 'timed'
       and (v_profile.sharing_paused_until is null or v_profile.sharing_paused_until > now())
     ) then
    raise exception 'Teilen ist pausiert. Setze das Teilen zuerst in der App fort.' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(v_profile.active_squad_ids), 0) = 0 then
    raise exception 'Du bist noch in keinem Squad.' using errcode = 'P0001';
  end if;

  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lng < -180 or p_lng > 180 then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;
  if p_accuracy_meters is not null and (p_accuracy_meters < 0 or p_accuracy_meters > 10000) then
    raise exception 'Ungültige Standortdaten.' using errcode = 'P0001';
  end if;

  if v_profile.sharing_precision = 'coarse' then
    v_lat := round(v_lat::numeric, 2)::double precision;
    v_lng := round(v_lng::numeric, 2)::double precision;
  end if;

  insert into public.locations (
    uid, lat, lng, accuracy_meters, speed_mps, heading, battery_level,
    is_charging, precision, sharing_mode, updated_at, expires_at, squad_ids,
    shared_once
  )
  values (
    v_uid, v_lat, v_lng, coalesce(p_accuracy_meters, 0), null, null,
    0, false, v_profile.sharing_precision, v_profile.sharing_mode, now(),
    now() + interval '24 hours', v_profile.active_squad_ids, true
  )
  on conflict (uid) do update set
    lat = excluded.lat,
    lng = excluded.lng,
    accuracy_meters = excluded.accuracy_meters,
    speed_mps = excluded.speed_mps,
    heading = excluded.heading,
    battery_level = excluded.battery_level,
    is_charging = excluded.is_charging,
    precision = excluded.precision,
    sharing_mode = excluded.sharing_mode,
    updated_at = excluded.updated_at,
    expires_at = excluded.expires_at,
    squad_ids = excluded.squad_ids,
    shared_once = true
  returning * into v_loc;

  return next v_loc;
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on function public.publish_location(
  double precision, double precision, double precision, double precision,
  double precision, double precision, boolean
) from public, anon;
grant execute on function public.publish_location(
  double precision, double precision, double precision, double precision,
  double precision, double precision, boolean
) to authenticated;

revoke all on function public.share_location_once(
  double precision, double precision, double precision
) from public, anon;
grant execute on function public.share_location_once(
  double precision, double precision, double precision
) to authenticated;
