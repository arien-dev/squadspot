// Local SQL tests for shared/supabase/migrations/0001_init.sql.
//
// Uses PGlite (Postgres compiled to WebAssembly) with a small shim for the
// Supabase auth schema, roles and auth.uid(). This verifies RLS policies,
// RPC behaviour, validation and privileges without a Supabase project.
//
// Run: cd shared/supabase/tests && npm ci && npm test

import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const migration = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');

let passed = 0;
const failures = [];

function check(name, condition, details = '') {
  if (condition) {
    passed += 1;
  } else {
    failures.push(`${name}${details ? `: ${details}` : ''}`);
    console.error(`FAIL  ${name}${details ? `: ${details}` : ''}`);
  }
}

function equal(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  check(name, ok, ok ? '' : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

async function expectError(name, fn, messagePart) {
  try {
    await fn();
    check(name, false, 'expected an error but the statement succeeded');
  } catch (error) {
    const message = String(error?.message ?? error);
    check(name, message.includes(messagePart), `expected error containing "${messagePart}", got "${message}"`);
  }
}

const db = new PGlite();

// ---------------------------------------------------------------------------
// Supabase shim (roles, auth schema, auth.uid(), realtime publication)
// ---------------------------------------------------------------------------
await db.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid
    language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  create publication supabase_realtime;

  -- Minimal Supabase Storage shim so the avatars bucket and its RLS policies
  -- are exercised by the migration tests.
  create schema storage;
  grant usage on schema storage to anon, authenticated;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null references storage.buckets (id),
    name text not null,
    owner uuid,
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[]
    language sql immutable
    as $$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;
  grant all on storage.buckets to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;
`);

await db.exec(migration);

const U = {
  anna: '00000000-0000-4000-8000-000000000001',
  ben: '00000000-0000-4000-8000-000000000002',
  carla: '00000000-0000-4000-8000-000000000003',
  dora: '00000000-0000-4000-8000-000000000004',
  emil: '00000000-0000-4000-8000-000000000005',
  finn: '00000000-0000-4000-8000-000000000006',
  gina: '00000000-0000-4000-8000-000000000007',
  hugo: '00000000-0000-4000-8000-000000000008',
  ida: '00000000-0000-4000-8000-000000000009',
  google: '00000000-0000-4000-8000-000000000010',
  googleName: '00000000-0000-4000-8000-000000000011',
};

async function asUser(uid, fn) {
  await db.exec('set role authenticated');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? '']);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

async function asAnon(fn) {
  await db.exec('set role anon');
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}

async function asAdmin(fn) {
  return fn();
}

async function q(sql, params = []) {
  const result = await db.query(sql, params);
  return result.rows;
}

async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0];
}

// ---------------------------------------------------------------------------
// 1. Profile bootstrap trigger
// ---------------------------------------------------------------------------
const seedUsers = [
  [U.anna, 'anna@example.com', 'Anna Adler'],
  [U.ben, 'ben@example.com', 'ben'],
  [U.carla, 'carla@example.com', 'Carla C'],
  [U.emil, 'emil@example.com', 'Emil E'],
  [U.finn, 'finn@example.com', 'Finn F'],
  [U.gina, 'gina@example.com', 'Gina G'],
  [U.hugo, 'hugo@example.com', 'Hugo H'],
  [U.ida, 'ida@example.com', 'Ida I'],
];
for (const [id, email, displayName] of seedUsers) {
  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)`,
    [id, email, JSON.stringify({ display_name: displayName })],
  );
}
await db.query(
  `insert into auth.users (id, email, raw_user_meta_data) values ($1, 'dora@example.com', '{}'::jsonb)`,
  [U.dora],
);

const annaProfile = await one('select * from public.profiles where id = $1', [U.anna]);
equal('trigger: display name from metadata', annaProfile.display_name, 'Anna Adler');
equal('trigger: initials from two words', annaProfile.initials, 'AA');
equal('trigger: email copied', annaProfile.email, 'anna@example.com');
equal('trigger: defaults', [annaProfile.sharing_mode, annaProfile.sharing_precision, annaProfile.active_squad_ids], ['live', 'precise', []]);

const doraProfile = await one('select * from public.profiles where id = $1', [U.dora]);
equal('trigger: email local part fallback', doraProfile.display_name, 'dora');
equal('trigger: fallback initials', doraProfile.initials, 'DO');

// Google OAuth users carry full_name / name instead of display_name.
await db.query(
  `insert into auth.users (id, email, raw_user_meta_data) values ($1, 'gina.google@example.com', $2::jsonb)`,
  [U.google, JSON.stringify({ full_name: 'Gina Google' })],
);
await db.query(
  `insert into auth.users (id, email, raw_user_meta_data) values ($1, 'nameless.google@example.com', $2::jsonb)`,
  [U.googleName, JSON.stringify({ name: 'Nur Name' })],
);
const googleProfile = await one('select * from public.profiles where id = $1', [U.google]);
equal('trigger: Google full_name used', googleProfile.display_name, 'Gina Google');
equal('trigger: Google full_name initials', googleProfile.initials, 'GG');
const googleNameProfile = await one('select * from public.profiles where id = $1', [U.googleName]);
equal('trigger: Google name used', googleNameProfile.display_name, 'Nur Name');

equal('compute_initials single word', (await one(`select public.compute_initials('Ben') as v`)).v, 'BE');
equal('compute_initials two words', (await one(`select public.compute_initials('  anna   maria adler ') as v`)).v, 'AM');
equal('compute_initials empty', (await one(`select public.compute_initials('') as v`)).v, '?');

// ---------------------------------------------------------------------------
// 2. Privilege surface
// ---------------------------------------------------------------------------
const grants = await one(`
  select
    has_table_privilege('authenticated', 'public.profiles', 'INSERT') as profile_insert,
    has_table_privilege('authenticated', 'public.squads', 'INSERT') as squad_insert,
    has_table_privilege('authenticated', 'public.squads', 'UPDATE') as squad_update,
    has_table_privilege('authenticated', 'public.squads', 'DELETE') as squad_delete,
    has_table_privilege('authenticated', 'public.locations', 'INSERT') as location_insert,
    has_table_privilege('authenticated', 'public.locations', 'UPDATE') as location_update,
    has_column_privilege('authenticated', 'public.profiles', 'email', 'UPDATE') as profile_email_update,
    has_column_privilege('authenticated', 'public.profiles', 'active_squad_ids', 'UPDATE') as profile_squads_update,
    has_column_privilege('authenticated', 'public.profiles', 'sharing_mode', 'UPDATE') as profile_mode_update,
    has_column_privilege('authenticated', 'public.profiles', 'avatar_path', 'UPDATE') as profile_avatar_update,
    has_function_privilege('anon', 'public.create_squad(text)', 'EXECUTE') as anon_create,
    has_function_privilege('anon', 'public.publish_location(double precision,double precision,double precision,double precision,double precision,double precision,boolean)', 'EXECUTE') as anon_publish,
    has_function_privilege('authenticated', 'public.create_squad(text)', 'EXECUTE') as auth_create,
    has_function_privilege('authenticated', 'public.leave_squad_internal(uuid,text)', 'EXECUTE') as auth_internal_leave,
    has_function_privilege('authenticated', 'public.get_squad_members()', 'EXECUTE') as auth_members,
    has_function_privilege('anon', 'public.get_squad_members()', 'EXECUTE') as anon_members,
    has_function_privilege('anon', 'public.publish_web_location(double precision,double precision,double precision)', 'EXECUTE') as anon_web_location,
    has_function_privilege('authenticated', 'public.publish_web_location(double precision,double precision,double precision)', 'EXECUTE') as auth_web_location
`);
equal('grants: no direct profile/squad/location writes', [grants.profile_insert, grants.squad_insert, grants.squad_update, grants.squad_delete, grants.location_insert, grants.location_update], [false, false, false, false, false, false]);
equal('grants: protected profile columns', [grants.profile_email_update, grants.profile_squads_update, grants.profile_mode_update], [false, false, true]);
equal('grants: avatar path update allowed', grants.profile_avatar_update, true);
equal('grants: RPC execute only for signed-in users', [grants.anon_create, grants.anon_publish, grants.auth_create, grants.auth_internal_leave, grants.auth_members, grants.anon_members, grants.anon_web_location, grants.auth_web_location], [false, false, true, false, true, false, false, true]);

// ---------------------------------------------------------------------------
// 3. RLS on profiles before any squad exists
// ---------------------------------------------------------------------------
equal('profiles: no cross-user reads without squad', (await asUser(U.ben, () => q('select id from public.profiles'))).length, 1);
const anonProfiles = await asAnon(() => q('select id from public.profiles'));
equal('profiles: anon receives no rows (RLS scoped to authenticated)', anonProfiles.length, 0);

// ---------------------------------------------------------------------------
// 4. create_squad / join_squad / RLS
// ---------------------------------------------------------------------------
const squad = await asUser(U.anna, () => one(`select * from public.create_squad('  Abendrunde  ')`));
check('create_squad: six character code', /^[A-Z0-9]{6}$/.test(squad.id), squad.id);
equal('create_squad: trimmed name and owner', [squad.name, squad.owner_uid, squad.member_uids], ['Abendrunde', U.anna, [U.anna]]);
equal('create_squad: profile lists the squad', (await one('select active_squad_ids from public.profiles where id = $1', [U.anna])).active_squad_ids, [squad.id]);

await expectError('create_squad: empty name rejected', () => asUser(U.anna, () => q(`select public.create_squad('   ')`)), 'Squad-Name');
await expectError('create_squad: anon blocked', () => asAnon(() => q(`select public.create_squad('X')`)), 'permission denied');

equal('squads: non-member cannot read the squad', (await asUser(U.ben, () => q('select id from public.squads'))).length, 0);
equal('squads: creator reads the squad', (await asUser(U.anna, () => q('select id from public.squads'))).length, 1);

const joined = await asUser(U.ben, () => one(`select * from public.join_squad($1)`, [squad.id.toLowerCase()]));
equal('join_squad: member appended', joined.member_uids, [U.anna, U.ben]);
equal('join_squad: profile lists the squad', (await one('select active_squad_ids from public.profiles where id = $1', [U.ben])).active_squad_ids, [squad.id]);
equal('join_squad: idempotent for members', (await asUser(U.ben, () => one(`select * from public.join_squad($1)`, [squad.id]))).member_uids, [U.anna, U.ben]);

await expectError('join_squad: unknown code', () => asUser(U.carla, () => q(`select public.join_squad('ZZZZZZ')`)), 'Kein Squad mit diesem Code gefunden.');
await expectError('join_squad: invalid code', () => asUser(U.carla, () => q(`select public.join_squad('abc')`)), 'genau 6 Zeichen');
equal('squads: outsider cannot read any squad row', (await asUser(U.carla, () => q('select * from public.squads'))).length, 0);

const visibleToBen = await asUser(U.ben, () => q('select id from public.profiles order by id'));
equal('profiles: direct select returns only the own row', visibleToBen.map((row) => row.id), [U.ben]);
const visibleToCarla = await asUser(U.carla, () => q('select id from public.profiles'));
equal('profiles: outsider sees only self', visibleToCarla.map((row) => row.id), [U.carla]);
const visibleSquadsToCarla = await asUser(U.carla, () => q('select id from public.squads'));
equal('squads: outsider sees none', visibleSquadsToCarla.length, 0);

// Member profiles come from get_squad_members(): public fields only, never
// email or the invite codes in active_squad_ids.
const membersSeenByBen = await asUser(U.ben, () => q('select * from public.get_squad_members() order by id'));
equal('get_squad_members: returns caller and squad-mates', membersSeenByBen.map((row) => row.id).sort(), [U.anna, U.ben].sort());
const annaAsSeenByBen = membersSeenByBen.find((row) => row.id === U.anna);
equal('get_squad_members: public fields for a squad-mate', [annaAsSeenByBen.display_name, annaAsSeenByBen.sharing_mode, annaAsSeenByBen.sharing_precision], ['Anna Adler', 'live', 'precise']);
check('get_squad_members: no email or active_squad_ids columns', !('email' in annaAsSeenByBen) && !('active_squad_ids' in annaAsSeenByBen), Object.keys(annaAsSeenByBen).join(','));
equal('get_squad_members: outsider gets only self', (await asUser(U.carla, () => q('select id from public.get_squad_members()'))).map((row) => row.id), [U.carla]);
await expectError('get_squad_members: anon denied', () => asAnon(() => q('select * from public.get_squad_members()')), 'permission denied');

// Regression: a squad-mate must not learn the invite code of another squad.
const privateSquad = await asUser(U.anna, () => one(`select * from public.create_squad('Nur Anna')`));
equal('profiles: own row still lists all squads', (await asUser(U.anna, () => one('select active_squad_ids from public.profiles where id = $1', [U.anna]))).active_squad_ids, [squad.id, privateSquad.id]);
const foreignSecret = await asUser(U.ben, () => q('select email, active_squad_ids from public.profiles where id = $1', [U.anna]));
equal('profiles: squad-mate cannot read email or squad IDs directly', foreignSecret.length, 0);
const annaMemberRow = (await asUser(U.ben, () => q('select * from public.get_squad_members()'))).find((row) => row.id === U.anna);
check('get_squad_members: does not leak the private squad code', !JSON.stringify(annaMemberRow).includes(privateSquad.id));
await asUser(U.anna, () => q('select public.leave_squad($1)', [privateSquad.id]));
equal('profiles: private squad removed after leaving', (await one('select active_squad_ids from public.profiles where id = $1', [U.anna])).active_squad_ids, [squad.id]);

await expectError('direct squad insert denied', () => asUser(U.carla, () => q(`insert into public.squads (id, name, owner_uid, member_uids) values ('ABCDEF', 'X', '${U.carla}', array['${U.carla}']::uuid[])`)), 'permission denied');
await expectError('protected profile column update denied', () => asUser(U.carla, () => q(`update public.profiles set active_squad_ids = array['ZZZZZZ'] where id = '${U.carla}'`)), 'permission denied');
await expectError('email update denied', () => asUser(U.anna, () => q(`update public.profiles set email = 'x@example.com' where id = '${U.anna}'`)), 'permission denied');

// Other users cannot update foreign profiles.
const updatedForeign = await asUser(U.carla, () => q(`update public.profiles set display_name = 'Hacked' where id = $1 returning id`, [U.anna]));
equal('profiles: foreign update affects no rows', updatedForeign.length, 0);

const renamedProfile = await asUser(U.anna, () => one(`update public.profiles set display_name = 'Anna B', initials = 'zz', sharing_precision = 'coarse' where id = $1 returning *`, [U.anna]));
equal('profiles: initials recomputed on update', renamedProfile.initials, 'AB');
equal('profiles: precision update allowed', renamedProfile.sharing_precision, 'coarse');

// Profile pictures: own Storage folder only, exposed to squad-mates via RPC.
const annaAvatar = `${U.anna}/11111111-2222-4333-8444-555555555555.jpg`;
const avatarProfile = await asUser(U.anna, () => one(
  `update public.profiles set avatar_path = $1 where id = $2 returning avatar_path`,
  [annaAvatar, U.anna],
));
equal('avatar: own path saved', avatarProfile.avatar_path, annaAvatar);
const annaAsSeenWithAvatar = await asUser(U.ben, () => one('select avatar_path from public.get_squad_members() where id = $1', [U.anna]));
equal('get_squad_members: avatar path for squad-mate', annaAsSeenWithAvatar.avatar_path, annaAvatar);
await expectError(
  'avatar: path in a foreign folder rejected',
  () => asUser(U.ben, () => q('update public.profiles set avatar_path = $1 where id = $2', [annaAvatar, U.ben])),
  'Ungültiger Avatar-Pfad.',
);
await expectError(
  'avatar: unsupported file type rejected',
  () => asUser(U.anna, () => q('update public.profiles set avatar_path = $1 where id = $2', [`${U.anna}/11111111-2222-4333-8444-555555555555.gif`, U.anna])),
  'Ungültiger Avatar-Pfad.',
);
const clearedAvatar = await asUser(U.anna, () => one('update public.profiles set avatar_path = null where id = $1 returning avatar_path', [U.anna]));
equal('avatar: path can be removed', clearedAvatar.avatar_path, null);
await asUser(U.anna, () => q('update public.profiles set avatar_path = $1 where id = $2', [annaAvatar, U.anna]));

// Storage bucket and policies for the avatars.
const avatarBucket = await one(`select * from storage.buckets where id = 'avatars'`);
equal('storage: avatars bucket is public with limits', [avatarBucket?.public, Number(avatarBucket?.file_size_limit), avatarBucket?.allowed_mime_types], [true, 2097152, ['image/jpeg', 'image/png', 'image/webp']]);
const uploadedAvatar = await asUser(U.anna, () => q(`insert into storage.objects (bucket_id, name) values ('avatars', $1) returning name`, [annaAvatar]));
equal('storage: user uploads into own avatar folder', uploadedAvatar.length, 1);
await expectError(
  'storage: upload into foreign avatar folder rejected',
  () => asUser(U.ben, () => q(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${U.anna}/22222222-2222-4333-8444-555555555555.jpg`])),
  'row-level security',
);
await expectError(
  'storage: anonymous upload rejected',
  () => asAnon(() => q(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${U.anna}/22222222-2222-4333-8444-555555555555.jpg`])),
  'row-level security',
);
const foreignAvatarDelete = await asUser(U.ben, () => q('delete from storage.objects where name = $1 returning name', [annaAvatar]));
equal('storage: cannot delete foreign avatar object', foreignAvatarDelete.length, 0);
const foreignObjects = await asUser(U.ben, () => q(`select name from storage.objects where bucket_id = 'avatars'`));
equal('storage: cannot list foreign avatar objects', foreignObjects.length, 0);
const ownObjects = await asUser(U.anna, () => q(`select name from storage.objects where bucket_id = 'avatars'`));
equal('storage: user lists own avatar objects', ownObjects.map((row) => row.name), [annaAvatar]);

// ---------------------------------------------------------------------------
// 5. Locations: publish, rounding, RLS, pause
// ---------------------------------------------------------------------------
const firstLocation = await asUser(U.anna, () => one(`select * from public.publish_location(52.52003, 13.40495, 12.5, 1.2, 90, 80, true)`));
equal('publish_location: returns row', [firstLocation.uid, firstLocation.lat, firstLocation.lng, firstLocation.precision], [U.anna, 52.52, 13.4, 'coarse']);
equal('publish_location: metadata from profile', [firstLocation.sharing_mode, firstLocation.squad_ids, firstLocation.is_charging, firstLocation.battery_level], ['live', [squad.id], true, 80]);
const expiresHours = (new Date(firstLocation.expires_at).getTime() - Date.now()) / 3_600_000;
check('publish_location: expires in about 24 hours', expiresHours > 23.5 && expiresHours <= 24.1, String(expiresHours));
check('publish_location: updated_at is server time', Math.abs(new Date(firstLocation.updated_at).getTime() - Date.now()) < 60_000);

await asUser(U.anna, () => q(`update public.profiles set sharing_precision = 'precise' where id = $1`, [U.anna]));
const preciseLocation = await asUser(U.anna, () => one(`select * from public.publish_location(52.52003, 13.40495, 12.5, null, null, 80, false)`));
equal('publish_location: precise keeps decimals', [preciseLocation.lat, preciseLocation.lng, preciseLocation.precision], [52.52003, 13.40495, 'precise']);
equal('publish_location: upsert keeps one row', (await one('select count(*)::int as c from public.locations')).c, 1);
equal('publish_location: app source by default', preciseLocation.source, 'app');

// One-time browser share: publishes a single fix marked source = 'web'.
const webLocation = await asUser(U.anna, () => one(`select * from public.publish_web_location(52.51, 13.41, 5)`));
equal('publish_web_location: marks source web', [webLocation.uid, webLocation.source, webLocation.lat], [U.anna, 'web', 52.51]);
const webHours = (new Date(webLocation.expires_at).getTime() - Date.now()) / 3_600_000;
check('publish_web_location: expires in about 1 hour', webHours > 0.5 && webHours <= 1.1, String(webHours));
equal('publish_web_location: visible to squad member', (await asUser(U.ben, () => one('select source from public.locations where uid = $1', [U.anna]))).source, 'web');
const afterWeb = await asUser(U.anna, () => one(`select * from public.publish_location(52.52003, 13.40495, 12.5, null, null, 80, false)`));
equal('publish_location: resets source to app after browser share', afterWeb.source, 'app');

await expectError('publish_location: invalid latitude rejected', () => asUser(U.anna, () => q(`select * from public.publish_location(999, 13, 10, null, null, 50, false)`)), 'Ungültige Standortdaten');
await expectError('direct location insert denied', () => asUser(U.anna, () => q(`insert into public.locations (uid, lat, lng, precision, sharing_mode) values ($1, 1, 1, 'precise', 'live')`, [U.anna])), 'permission denied');

equal('locations: squad member sees the location', (await asUser(U.ben, () => q('select uid from public.locations'))).map((row) => row.uid), [U.anna]);
equal('locations: outsider sees nothing', (await asUser(U.carla, () => q('select uid from public.locations'))).length, 0);
equal('locations: owner sees own location', (await asUser(U.anna, () => q('select uid from public.locations'))).length, 1);

await asUser(U.anna, () => q(`update public.profiles set sharing_mode = 'paused' where id = $1`, [U.anna]));
equal('locations: hidden while paused', (await asUser(U.ben, () => q('select uid from public.locations'))).length, 0);
const pausedPublish = await asUser(U.anna, () => q(`select * from public.publish_location(52.5, 13.4, 10, null, null, 50, false)`));
equal('publish_location: paused returns no row', pausedPublish.length, 0);
equal('publish_location: paused removes the own row', (await one('select count(*)::int as c from public.locations where uid = $1', [U.anna])).c, 0);
const pausedWeb = await asUser(U.anna, () => q(`select * from public.publish_web_location(52.5, 13.4, 10)`));
equal('publish_web_location: paused returns no row', pausedWeb.length, 0);

await asUser(U.anna, () => q(`update public.profiles set sharing_mode = 'timed', sharing_paused_until = now() - interval '1 minute' where id = $1`, [U.anna]));
const liveAgain = await asUser(U.anna, () => one(`select * from public.publish_location(52.5, 13.4, 10, null, null, 50, false)`));
equal('publish_location: expired timer is live again', liveAgain.sharing_mode, 'timed');
equal('locations: visible after timer expiry', (await asUser(U.ben, () => q('select uid from public.locations'))).length, 1);

await asUser(U.anna, () => q(`update public.profiles set sharing_paused_until = now() + interval '1 hour' where id = $1`, [U.anna]));
equal('locations: hidden while timer is running', (await asUser(U.ben, () => q('select uid from public.locations'))).length, 0);
await asUser(U.anna, () => q(`update public.profiles set sharing_mode = 'live', sharing_paused_until = null where id = $1`, [U.anna]));
await asUser(U.anna, () => q(`select * from public.publish_location(52.5, 13.4, 10, null, null, 50, false)`));

const deletedOwn = await asUser(U.anna, () => q('delete from public.locations where uid = $1 returning uid', [U.anna]));
equal('locations: owner can delete own row', deletedOwn.length, 1);
const deletedForeign = await asUser(U.ben, () => q('delete from public.locations where uid = $1 returning uid', [U.anna]));
equal('locations: other member cannot delete foreign row', deletedForeign.length, 0);
await asAdmin(() => q(`update public.locations set expires_at = now() - interval '1 minute' where uid = $1`, [U.anna]));
equal('locations: expired row hidden', (await asUser(U.ben, () => q('select uid from public.locations'))).length, 0);
await asUser(U.anna, () => q(`select * from public.publish_location(52.5, 13.4, 10, null, null, 50, false)`));

// ---------------------------------------------------------------------------
// 6. rename_squad, leave_squad, owner transfer
// ---------------------------------------------------------------------------
const renamedSquad = await asUser(U.ben, () => one(`select * from public.rename_squad($1, 'Nachtrunde')`, [squad.id]));
equal('rename_squad: member renames', renamedSquad.name, 'Nachtrunde');
await expectError('rename_squad: outsider denied', () => asUser(U.carla, () => q(`select * from public.rename_squad($1, 'X')`, [squad.id])), 'Keine Berechtigung');

await asUser(U.anna, () => q(`select public.leave_squad($1)`, [squad.id]));
const afterOwnerLeft = await one('select * from public.squads where id = $1', [squad.id]);
equal('leave_squad: owner transfers to remaining member', [afterOwnerLeft.owner_uid, afterOwnerLeft.member_uids], [U.ben, [U.ben]]);
equal('leave_squad: leaver profile updated', (await one('select active_squad_ids from public.profiles where id = $1', [U.anna])).active_squad_ids, []);
equal('leave_squad: leaver sees no squad', (await asUser(U.anna, () => q('select id from public.squads'))).length, 0);
equal('leave_squad: outsider sees no location', (await asUser(U.anna, () => q('select uid from public.locations'))).length, 0);

await asUser(U.ben, () => q(`select public.leave_squad($1)`, [squad.id]));
equal('leave_squad: last member deletes the squad', (await one('select count(*)::int as c from public.squads where id = $1', [squad.id])).c, 0);
equal('leave_squad: no squads remain', (await one('select count(*)::int as c from public.squads')).c, 0);

// ---------------------------------------------------------------------------
// 7. Limits: 30 squads per user, 50 members per squad
// ---------------------------------------------------------------------------
const fullSquad = await asUser(U.finn, () => one(`select * from public.create_squad('Voll')`));
for (let index = 0; index < 30; index += 1) {
  await asUser(U.emil, () => one(`select * from public.create_squad($1)`, [`Squad ${index}`]));
}
equal('create_squad: 30 squads allowed', (await one(`select count(*)::int as c from public.squads where owner_uid = $1`, [U.emil])).c, 30);
await expectError('create_squad: 31st squad rejected', () => asUser(U.emil, () => q(`select public.create_squad('Zu viel')`)), 'zu vielen Squads');
await expectError('join_squad: 31st squad rejected', () => asUser(U.emil, () => q(`select public.join_squad($1)`, [fullSquad.id])), 'zu vielen Squads');
const memberIds = Array.from({ length: 49 }, (_, index) => {
  const suffix = String(index + 100).padStart(12, '0');
  return `00000000-0000-4000-8000-${suffix}`;
});
await asAdmin(() => q(`update public.squads set member_uids = $1::uuid[] where id = $2`, [[U.finn, ...memberIds], fullSquad.id]));
await expectError('join_squad: full squad rejected', () => asUser(U.gina, () => q(`select * from public.join_squad($1)`, [fullSquad.id])), 'Squad ist voll');
await asAdmin(() => q(`update public.squads set name = name`));

// ---------------------------------------------------------------------------
// 8. delete_my_account: owner transfer + auth user removal
// ---------------------------------------------------------------------------
const accountSquad = await asUser(U.hugo, () => one(`select * from public.create_squad('Hugo Squad')`));
await asUser(U.ida, () => q(`select * from public.join_squad($1)`, [accountSquad.id]));
await asUser(U.ida, () => q(`select * from public.publish_location(48.1, 11.5, 8, null, null, 60, false)`));
const idaAvatar = `${U.ida}/33333333-2222-4333-8444-555555555555.jpg`;
await asAdmin(() => q(`insert into storage.objects (bucket_id, name) values ('avatars', $1), ('avatars', $2)`, [idaAvatar, `${U.anna}/44444444-2222-4333-8444-555555555555.jpg`]));
// Current Supabase projects reject direct SQL DELETE on Storage tables
// (statement-level trigger unless storage.allow_delete_query=true). Mirror
// that guard so this test fails if delete_my_account() ever deletes storage
// rows directly; real cleanup goes through the Storage API in the web client.
await db.exec(`
  create function storage.prevent_direct_deletes() returns trigger
    language plpgsql as $$
  begin
    if current_setting('storage.allow_delete_query', true) is distinct from 'true' then
      raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.' using errcode = '42501';
    end if;
    return null;
  end $$;
  create trigger squadspot_test_prevent_storage_deletes
    before delete on storage.objects
    for each statement execute function storage.prevent_direct_deletes();
`);

await expectError('delete_my_account: anon denied', () => asAnon(() => q('select public.delete_my_account()')), 'permission denied');
await asUser(U.ida, () => q('select public.delete_my_account()'));
equal('delete_my_account: auth user removed', (await one('select count(*)::int as c from auth.users where id = $1', [U.ida])).c, 0);
equal('delete_my_account: profile and location removed', [(await one('select count(*)::int as c from public.profiles where id = $1', [U.ida])).c, (await one('select count(*)::int as c from public.locations where uid = $1', [U.ida])).c], [0, 0]);
equal('delete_my_account: does not touch storage rows directly', [
  (await one('select count(*)::int as c from storage.objects where name = $1', [idaAvatar])).c,
  (await one('select count(*)::int as c from storage.objects where name = $1', [`${U.anna}/44444444-2222-4333-8444-555555555555.jpg`])).c,
], [1, 1]);

const afterMemberDeleted = await one('select * from public.squads where id = $1', [accountSquad.id]);
equal('delete_my_account: squad keeps remaining member', afterMemberDeleted.member_uids, [U.hugo]);

await asUser(U.hugo, () => q('select public.delete_my_account()'));
equal('delete_my_account: last owner removes the squad', (await one('select count(*)::int as c from public.squads where id = $1', [accountSquad.id])).c, 0);
equal('delete_my_account: owner auth user removed', (await one('select count(*)::int as c from auth.users where id = $1', [U.hugo])).c, 0);

// ---------------------------------------------------------------------------
// 9. Migration is idempotent
// ---------------------------------------------------------------------------
await db.exec(migration);
check('migration: can be re-run', true);
equal('migration: avatars bucket kept once', (await one(`select count(*)::int as c from storage.buckets where id = 'avatars'`)).c, 1);
equal('migration: avatar policies recreated once', (await one(`select count(*)::int as c from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'squadspot_avatars_%'`)).c, 4);
equal('migration: avatar path kept after re-run', (await one('select avatar_path from public.profiles where id = $1', [U.anna])).avatar_path, annaAvatar);

// ---------------------------------------------------------------------------

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
