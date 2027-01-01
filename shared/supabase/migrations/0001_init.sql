-- SquadSpot – Supabase schema, row level security and RPCs.
--
-- Run once in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- The migration is idempotent: it can be run again without breaking data.
--
-- Model:
--   profiles(id = auth.users.id, display_name, initials, email, sharing_mode,
--            sharing_precision, sharing_paused_until, active_squad_ids, ...)
--   squads(id = invite code, name, owner_uid, member_uids, created_at)
--   locations(uid, lat, lng, accuracy_meters, speed_mps, heading,
--             battery_level, is_charging, precision, sharing_mode,
--             updated_at, expires_at, squad_ids)
--
-- All writes to squads and locations go through SECURITY DEFINER RPCs.
-- Clients can read only rows that the RLS policies allow.

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_code text := '';
  i integer;
begin
  for i in 0..5 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 36) + 1, 1);
  end loop;
  return v_code;
end;
$$;

create or replace function public.compute_initials(p_name text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_words text[];
  v_raw text;
begin
  if v_name = '' then
    return '?';
  end if;
  v_words := regexp_split_to_array(v_name, '\s+');
  if coalesce(array_length(v_words, 1), 0) <= 1 then
    v_raw := substr(v_name, 1, 2);
  else
    v_raw := substr(v_words[1], 1, 1) || substr(v_words[2], 1, 1);
  end if;
  return left(upper(v_raw), 2);
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  initials text not null default '' check (char_length(initials) between 0 and 2),
  email text not null default '' check (char_length(email) <= 254),
  avatar_path text,
  sharing_mode text not null default 'live'
    check (sharing_mode in ('live', 'paused', 'timed')),
  sharing_precision text not null default 'precise'
    check (sharing_precision in ('precise', 'coarse')),
  sharing_paused_until timestamptz,
  active_squad_ids text[] not null default '{}'
    check (cardinality(active_squad_ids) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_pause_consistency
    check ((sharing_mode = 'timed') = (sharing_paused_until is not null)),
  constraint profiles_avatar_path_check
    check (avatar_path is null or char_length(avatar_path) between 1 and 120)
);

-- Existing databases: add the avatar column without losing data.
alter table public.profiles add column if not exists avatar_path text;
do $avatar_col$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_avatar_path_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_avatar_path_check
      check (avatar_path is null or char_length(avatar_path) between 1 and 120);
  end if;
end $avatar_col$;

create table if not exists public.squads (
  id text primary key check (id ~ '^[A-Z0-9]{6}$'),
  name text not null check (char_length(name) between 1 and 60),
  owner_uid uuid not null references public.profiles (id) on delete cascade,
  member_uids uuid[] not null check (cardinality(member_uids) between 1 and 50),
  created_at timestamptz not null default now(),
  constraint squads_owner_is_member check (owner_uid = any (member_uids))
);

create table if not exists public.locations (
  uid uuid primary key references public.profiles (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_meters double precision not null default 0
    check (accuracy_meters between 0 and 10000),
  speed_mps double precision
    check (speed_mps is null or speed_mps between 0 and 150),
  heading double precision
    check (heading is null or heading between 0 and 360),
  battery_level double precision not null default 0
    check (battery_level between 0 and 100),
  is_charging boolean not null default false,
  precision text not null check (precision in ('precise', 'coarse')),
  sharing_mode text not null check (sharing_mode in ('live', 'paused', 'timed')),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  squad_ids text[] not null default '{}' check (cardinality(squad_ids) <= 30),
  source text not null default 'app' check (source in ('app', 'web'))
);

-- Existing databases: add the source column without losing data.
alter table public.locations add column if not exists source text not null default 'app';

create index if not exists locations_expires_at_idx on public.locations (expires_at);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Creates a profile for every new auth user. Clients pass display_name in
-- signUp options.data; the email local part is the fallback.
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
  -- Google OAuth supplies full_name / name instead of display_name.
  if v_name = '' then
    v_name := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''));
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profiles always derive initials and updated_at on the server. Direct
-- client updates (role authenticated/anon) cannot change protected columns;
-- RPCs run as the function owner and may update active_squad_ids.
create or replace function public.profiles_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.email := old.email;
    new.created_at := old.created_at;
    new.active_squad_ids := old.active_squad_ids;
  end if;
  new.display_name := btrim(new.display_name);
  new.initials := public.compute_initials(new.display_name);
  if new.avatar_path is not null then
    new.avatar_path := btrim(new.avatar_path);
    -- Avatars live in the public Storage bucket "avatars" below
    -- "<own uid>/<file>". Reject paths that point at another user's folder.
    if new.avatar_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.(jpg|jpeg|png|webp)$'
       or split_part(new.avatar_path, '/', 1) <> new.id::text then
      raise exception 'Ungültiger Avatar-Pfad.' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_before_update on public.profiles;
create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.profiles_before_update();

-- ---------------------------------------------------------------------------
-- RLS helper functions (security definer to avoid recursive RLS checks)
-- ---------------------------------------------------------------------------

create or replace function public.shares_squad(p_target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles me
    join public.profiles them on them.id = p_target
    where me.id = auth.uid()
      and me.id <> them.id
      and me.active_squad_ids && them.active_squad_ids
  );
$$;

create or replace function public.can_see_location(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles me
    join public.profiles owner_profile on owner_profile.id = p_owner
    where me.id = auth.uid()
      and me.id <> owner_profile.id
      and me.active_squad_ids && owner_profile.active_squad_ids
      and (
        owner_profile.sharing_mode = 'live'
        or (
          owner_profile.sharing_mode = 'timed'
          and owner_profile.sharing_paused_until is not null
          and owner_profile.sharing_paused_until <= now()
        )
      )
  );
$$;

-- Public profile fields of the caller and everyone who shares at least one
-- squad with them. Rows in public.profiles are only readable by their owner,
-- so email and active_squad_ids of other members never leave the database.
-- The return type gains avatar_path, so the function is dropped first to
-- allow running this migration on existing databases.
drop function if exists public.get_squad_members();
create function public.get_squad_members()
returns table (
  id uuid,
  display_name text,
  initials text,
  avatar_path text,
  sharing_mode text,
  sharing_precision text,
  sharing_paused_until timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.display_name,
    p.initials,
    p.avatar_path,
    p.sharing_mode,
    p.sharing_precision,
    p.sharing_paused_until,
    p.created_at,
    p.updated_at
  from public.profiles p
  where auth.uid() is not null
    and (p.id = auth.uid() or public.shares_squad(p.id))
  order by p.created_at, p.id;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.squads enable row level security;
alter table public.locations enable row level security;

-- Only the owner can select a profile row directly. Squad members are read
-- through public.get_squad_members(), which exposes public fields only.
-- This also keeps email and active_squad_ids out of Realtime payloads that
-- squad-mates could receive.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists squads_select on public.squads;
create policy squads_select on public.squads
  for select to authenticated
  using (auth.uid() = any (member_uids));

drop policy if exists locations_select on public.locations;
create policy locations_select on public.locations
  for select to authenticated
  using (
    uid = auth.uid()
    or (
      expires_at > now()
      and sharing_mode <> 'paused'
      and public.can_see_location(uid)
    )
  );

drop policy if exists locations_delete on public.locations;
create policy locations_delete on public.locations
  for delete to authenticated
  using (uid = auth.uid());

-- ---------------------------------------------------------------------------
-- Privileges
--
-- Supabase grants ALL on public tables to anon/authenticated by default.
-- Revoke that and grant only the minimal surface.
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.squads, public.locations from anon, authenticated;

grant select on public.profiles, public.squads, public.locations to authenticated;
-- The anonymous select is only used by the daily keep-alive request. RLS
-- policies are scoped to authenticated, so anon always receives zero rows.
grant select on public.profiles to anon;

grant update (display_name, initials, sharing_mode, sharing_precision, sharing_paused_until, avatar_path)
  on public.profiles to authenticated;
grant delete on public.locations to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: profile pictures
--
-- One public bucket "avatars" with one folder per user ("<uid>/<file>").
-- Authenticated users may only write/delete inside their own folder; the
-- public read URL is shared through profiles.avatar_path / get_squad_members.
-- Skipped on databases without Supabase Storage (for example PGlite tests
-- without a storage shim).
-- ---------------------------------------------------------------------------

do $storage_setup$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set
      public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

    drop policy if exists "squadspot_avatars_read" on storage.objects;
    create policy "squadspot_avatars_read" on storage.objects
      for select to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = auth.uid()::text
      );

    drop policy if exists "squadspot_avatars_insert" on storage.objects;
    create policy "squadspot_avatars_insert" on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = auth.uid()::text
      );

    drop policy if exists "squadspot_avatars_update" on storage.objects;
    create policy "squadspot_avatars_update" on storage.objects
      for update to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = auth.uid()::text
      )
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = auth.uid()::text
      );

    drop policy if exists "squadspot_avatars_delete" on storage.objects;
    create policy "squadspot_avatars_delete" on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end $storage_setup$;

-- ---------------------------------------------------------------------------
-- RPC: create_squad
-- ---------------------------------------------------------------------------

create or replace function public.create_squad(p_name text)
returns public.squads
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_code text;
  v_squad public.squads;
  v_ids text[];
  v_attempt integer;
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('profile:' || v_uid::text, 0));

  select active_squad_ids into v_ids from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'Dein Profil konnte nicht geladen werden.' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(v_ids), 0) >= 30 then
    raise exception 'Du bist bereits in zu vielen Squads.' using errcode = 'P0001';
  end if;

  for v_attempt in 1..8 loop
    v_code := public.generate_invite_code();
    begin
      insert into public.squads (id, name, owner_uid, member_uids)
      values (v_code, v_name, v_uid, array[v_uid])
      returning * into v_squad;
    exception when unique_violation then
      continue;
    end;
    update public.profiles
      set active_squad_ids = array_append(active_squad_ids, v_code)
      where id = v_uid;
    return v_squad;
  end loop;

  raise exception 'Squad konnte nicht erstellt werden.' using errcode = 'P0001';
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: join_squad
-- ---------------------------------------------------------------------------

create or replace function public.join_squad(p_code text)
returns public.squads
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_squad public.squads;
  v_ids text[];
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;
  if v_code !~ '^[A-Z0-9]{6}$' then
    raise exception 'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('profile:' || v_uid::text, 0));

  select active_squad_ids into v_ids from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'Dein Profil konnte nicht geladen werden.' using errcode = 'P0001';
  end if;

  select * into v_squad from public.squads where id = v_code for update;
  if not found then
    raise exception 'Kein Squad mit diesem Code gefunden.' using errcode = 'P0001';
  end if;

  if v_uid = any (v_squad.member_uids) and v_code = any (v_ids) then
    return v_squad;
  end if;

  if not (v_code = any (v_ids)) and cardinality(v_ids) >= 30 then
    raise exception 'Du bist bereits in zu vielen Squads.' using errcode = 'P0001';
  end if;

  if not (v_uid = any (v_squad.member_uids)) then
    if cardinality(v_squad.member_uids) >= 50 then
      raise exception 'Dieser Squad ist voll.' using errcode = 'P0001';
    end if;
    update public.squads
      set member_uids = array_append(member_uids, v_uid)
      where id = v_code
      returning * into v_squad;
  end if;

  if not (v_code = any (v_ids)) then
    update public.profiles
      set active_squad_ids = array_append(active_squad_ids, v_code)
      where id = v_uid;
  end if;

  return v_squad;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: leave_squad, rename_squad
-- ---------------------------------------------------------------------------

create or replace function public.leave_squad_internal(p_uid uuid, p_squad_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_squad public.squads;
  v_remaining uuid[];
  v_new_owner uuid;
  v_ids text[];
begin
  select * into v_squad from public.squads where id = p_squad_id for update;
  if found and p_uid = any (v_squad.member_uids) then
    v_remaining := array_remove(v_squad.member_uids, p_uid);
    if cardinality(v_remaining) = 0 then
      delete from public.squads where id = p_squad_id;
    elsif v_squad.owner_uid = p_uid then
      select candidate into v_new_owner
      from unnest(v_remaining) as candidate
      order by candidate::text
      limit 1;
      update public.squads
        set member_uids = v_remaining, owner_uid = v_new_owner
        where id = p_squad_id;
    else
      update public.squads
        set member_uids = v_remaining
        where id = p_squad_id;
    end if;
  end if;

  update public.profiles
    set active_squad_ids = array_remove(active_squad_ids, p_squad_id)
    where id = p_uid
    returning active_squad_ids into v_ids;
  if found and cardinality(v_ids) = 0 then
    delete from public.locations where uid = p_uid;
  end if;
end;
$$;

create or replace function public.leave_squad(p_squad_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('profile:' || v_uid::text, 0));
  perform public.leave_squad_internal(v_uid, p_squad_id);
end;
$$;

create or replace function public.rename_squad(p_squad_id text, p_name text)
returns public.squads
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_squad public.squads;
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.' using errcode = 'P0001';
  end if;
  select * into v_squad from public.squads where id = p_squad_id for update;
  if not found or not (v_uid = any (v_squad.member_uids)) then
    raise exception 'Keine Berechtigung für diesen Squad.' using errcode = 'P0001';
  end if;
  update public.squads set name = v_name where id = p_squad_id returning * into v_squad;
  return v_squad;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: publish_location
--
-- Rounds coordinates for "coarse" profiles, stamps server time and sets
-- expires_at to 24 hours from now. When sharing is paused or the user has no
-- squad, the own location is removed and an empty result set is returned.
-- ---------------------------------------------------------------------------

drop function if exists public.publish_location(
  double precision, double precision, double precision, double precision,
  double precision, double precision, boolean
);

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
    is_charging, precision, sharing_mode, updated_at, expires_at, squad_ids, source
  )
  values (
    v_uid, v_lat, v_lng, coalesce(p_accuracy_meters, 0), p_speed_mps, p_heading,
    coalesce(p_battery_level, 0), coalesce(p_is_charging, false),
    v_profile.sharing_precision, v_profile.sharing_mode, now(),
    now() + interval '24 hours', v_profile.active_squad_ids, 'app'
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
    source = 'app'
  returning * into v_loc;

  return next v_loc;
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: publish_web_location
--
-- One-time share from the browser for users without the app. Runs the same
-- checks as publish_location, marks the row as source = 'web' and shortens
-- the expiry to one hour. The row is not updated afterwards.
-- ---------------------------------------------------------------------------

create or replace function public.publish_web_location(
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
  v_row public.locations;
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;

  for v_row in
    select * from public.publish_location(
      p_lat, p_lng, coalesce(p_accuracy_meters, 0), null, null, 0, false
    )
  loop
    update public.locations
      set source = 'web',
          updated_at = now(),
          expires_at = now() + interval '1 hour'
      where uid = v_uid
      returning * into v_row;
    return next v_row;
  end loop;
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: delete_my_account
--
-- Clients re-authenticate with the password before calling this function.
-- Leaves all squads (with owner transfer), removes the location, profile
-- and the auth user. Profile picture objects are removed by the client through
-- the Storage API before this call; Supabase rejects direct SQL deletes on
-- storage tables.
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ids text[];
  v_squad_id text;
begin
  if v_uid is null then
    raise exception 'Du bist nicht angemeldet.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('profile:' || v_uid::text, 0));

  select active_squad_ids into v_ids from public.profiles where id = v_uid;
  if not found then
    delete from auth.users where id = v_uid;
    return;
  end if;

  foreach v_squad_id in array coalesce(v_ids, '{}') loop
    perform public.leave_squad_internal(v_uid, v_squad_id);
  end loop;

  delete from public.locations where uid = v_uid;
  delete from public.profiles where id = v_uid;
  delete from auth.users where id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke all on function public.generate_invite_code() from public, anon, authenticated;
revoke all on function public.compute_initials(text) from public, anon, authenticated;
grant execute on function public.compute_initials(text) to authenticated, anon;

revoke all on function public.shares_squad(uuid) from public, anon;
grant execute on function public.shares_squad(uuid) to authenticated;

revoke all on function public.can_see_location(uuid) from public, anon;
grant execute on function public.can_see_location(uuid) to authenticated;

revoke all on function public.get_squad_members() from public, anon;
grant execute on function public.get_squad_members() to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.profiles_before_update() from public, anon, authenticated;

revoke all on function public.leave_squad_internal(uuid, text) from public, anon, authenticated;

revoke all on function public.create_squad(text) from public, anon;
grant execute on function public.create_squad(text) to authenticated;

revoke all on function public.join_squad(text) from public, anon;
grant execute on function public.join_squad(text) to authenticated;

revoke all on function public.leave_squad(text) from public, anon;
grant execute on function public.leave_squad(text) to authenticated;

revoke all on function public.rename_squad(text, text) from public, anon;
grant execute on function public.rename_squad(text, text) to authenticated;

revoke all on function public.publish_location(
  double precision, double precision, double precision, double precision,
  double precision, double precision, boolean
) from public, anon;
grant execute on function public.publish_location(
  double precision, double precision, double precision, double precision,
  double precision, double precision, boolean
) to authenticated;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

revoke all on function public.publish_web_location(double precision, double precision, double precision)
  from public, anon;
grant execute on function public.publish_web_location(double precision, double precision, double precision)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
--
-- Clients subscribe to postgres_changes and reload their directory when a
-- row changes. Realtime applies the RLS policies above for each subscriber:
-- profiles events reach only the owner, squads events reach members and
-- locations events reach members who may see the location. Changes of other
-- members arrive through squads/locations events or the periodic reload.
-- REPLICA IDENTITY FULL lets Realtime evaluate policies on old rows too.
-- ---------------------------------------------------------------------------

alter table public.profiles replica identity full;
alter table public.squads replica identity full;
alter table public.locations replica identity full;

do $pub$
begin
  alter publication supabase_realtime add table public.profiles;
exception when others then null;
end $pub$;

do $pub$
begin
  alter publication supabase_realtime add table public.squads;
exception when others then null;
end $pub$;

do $pub$
begin
  alter publication supabase_realtime add table public.locations;
exception when others then null;
end $pub$;

-- ---------------------------------------------------------------------------
-- Cleanup of expired locations (optional, free on Supabase via pg_cron).
-- RLS already hides expired rows, so the app works even when pg_cron is not
-- available. Enable "pg_cron" in Dashboard -> Database -> Extensions and run
-- this migration again if the notice below appears.
-- ---------------------------------------------------------------------------

do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule(
    'squadspot-cleanup-expired-locations',
    '17 * * * *',
    $job$delete from public.locations where expires_at < now() - interval '1 day'$job$
  );
exception when others then
  raise notice 'pg_cron nicht eingerichtet (%): abgelaufene Standorte werden nur ausgeblendet.', sqlerrm;
end $cron$;
