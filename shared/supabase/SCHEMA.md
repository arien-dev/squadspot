# SquadSpot — Supabase data contract

This is the single backend contract for Android, iOS and Web. The backend is a
Supabase project (free plan, no credit card): Postgres, Auth (email/password),
Realtime, Storage (profile pictures in the public `avatars` bucket) and RPCs.
There is **no Firebase** anywhere.

The SQL that implements everything below lives in
[`migrations/0001_init.sql`](migrations/0001_init.sql) and is tested locally with
PGlite in [`tests/run-tests.mjs`](tests/run-tests.mjs).

## Tables (PostgREST JSON uses snake_case)

### `profiles`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Equal to `auth.users.id`. |
| `display_name` | text | 1–60 characters. |
| `initials` | text | 0–2 uppercase letters. Always recomputed by the server from `display_name` on update. |
| `avatar_path` | text \| null | Own Storage object path `<uid>/<uuid>.(jpg\|jpeg\|png\|webp)`; validated by the `profiles_before_update` trigger. `null` = show initials. |
| `email` | text | Copied from the auth user on sign-up. Read-only for clients. |
| `sharing_mode` | text | `live` \| `paused` \| `timed`. |
| `sharing_precision` | text | `precise` \| `coarse`. |
| `sharing_paused_until` | timestamptz \| null | Non-null exactly when `sharing_mode = 'timed'`. |
| `active_squad_ids` | text[] | Max 30. **Only changed by RPCs**, never by direct client updates. |
| `created_at`, `updated_at` | timestamptz | Server time. |

A profile row is created automatically by an `auth.users` trigger on sign-up.
The display name comes from `signUp(..., options.data.display_name)`; the email
local part is the fallback. Clients never insert or delete profiles directly.
A profile row is readable only by its owner (`id = auth.uid()`), and Realtime
sends `profiles` changes only to the owner. Squad-mates read the public fields
(`id`, `display_name`, `initials`, `avatar_path`, `sharing_mode`,
`sharing_precision`, `sharing_paused_until`, `created_at`, `updated_at`) through
the `get_squad_members` RPC; `email` and `active_squad_ids` (with other squads'
invite codes) never leave the database for other members.

### `squads`

| Column | Type | Notes |
|---|---|---|
| `id` | text | Six-character invite code `^[A-Z0-9]{6}$`. Equals `inviteCode`. |
| `name` | text | 1–60 characters. |
| `owner_uid` | uuid | Always a member. |
| `member_uids` | uuid[] | 1–50 entries. |
| `created_at` | timestamptz | Server time. |

Clients only `select`. Create, join, leave, owner transfer and rename go through
the RPCs below.

### `locations`

| Column | Type | Notes |
|---|---|---|
| `uid` | uuid | Primary key = `auth.users.id`. |
| `lat`, `lng` | double precision | Server rounds to 2 decimals when the profile is `coarse`. |
| `accuracy_meters` | double precision | 0–10000. |
| `speed_mps`, `heading` | double precision \| null | 0–150 / 0–360. |
| `battery_level` | double precision | 0–100. |
| `is_charging` | boolean | |
| `precision` | text | Copied from the profile by the server. |
| `sharing_mode` | text | Copied from the profile by the server. |
| `updated_at` | timestamptz | Server time of the write. |
| `expires_at` | timestamptz | Server time + 24 hours. |
| `squad_ids` | text[] | Copied from `profiles.active_squad_ids` by the server. |
| `source` | text | `app` \| `web`. `web` marks a one-time browser share (RPC `publish_web_location`, expires after 1 hour). |

Writes go through `publish_location` (upsert, sets `source = 'app'`), `publish_web_location` (one-time browser share, sets `source = 'web'` and `expires_at = now() + 1 hour`) and `delete` (own row only).
There is no direct insert/update grant. `expires_at` is also cleaned up by an
optional `pg_cron` job; RLS hides expired rows even without it.

### Storage: `avatars` bucket (profile pictures)

The migration creates a **public** Supabase Storage bucket named `avatars`
(2 MiB limit, MIME types `image/jpeg`, `image/png`, `image/webp`). Object keys
are `<uid>/<uuid>.<ext>`; the folder must be the owner's uid.

- **Read:** public URLs (`/storage/v1/object/public/avatars/<avatar_path>`).
  The uuid in the filename makes the URL unguessable, but the file is readable
  by anyone who has the URL. The `SELECT` policy for `authenticated` matches
  only the own uid folder, so clients can list their own uploads but cannot
  enumerate other users' avatar objects.
- **Insert / update / delete:** allowed only for objects whose first folder is
  `auth.uid()::text` (`(storage.foldername(name))[1] = auth.uid()::text`).
- **Profile link:** the `profiles_before_update` trigger accepts only paths in
  the caller's own uid folder with filename
  `[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.(jpg|jpeg|png|webp)`; anything else raises
  `Ungültiger Avatar-Pfad.`.
- **Cleanup:** the web client removes replaced/removed objects through the
  Storage API (best effort) and removes the current avatar before deleting the
  account. `delete_my_account()` does not touch `storage.objects`: current
  Supabase projects reject direct SQL deletes on Storage tables with a
  statement-level trigger. An account deleted only in a native app keeps a
  previously web-uploaded avatar object; remove it in the Supabase dashboard.

## RPCs (call with named parameters)

| RPC | Parameters | Returns | Notes / errors (German `message`) |
|---|---|---|---|
| `create_squad` | `p_name` text | squad row | Errors: `Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.`, `Du bist bereits in zu vielen Squads.` |
| `join_squad` | `p_code` text | squad row | Case-insensitive code. Idempotent for members. Errors: `Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).`, `Kein Squad mit diesem Code gefunden.`, `Du bist bereits in zu vielen Squads.`, `Dieser Squad ist voll.` |
| `leave_squad` | `p_squad_id` text | void | Removes membership. Owner transfer goes to the alphabetically first remaining member (by uid text); the last member deletes the squad. Also removes the own location when no squad remains. |
| `rename_squad` | `p_squad_id` text, `p_name` text | squad row | Any member. Error: `Keine Berechtigung für diesen Squad.` |
| `publish_location` | `p_lat`, `p_lng`, `p_accuracy_meters`, `p_speed_mps`, `p_heading`, `p_battery_level`, `p_is_charging` | set of location rows | **Returns an array**: one row when published, an empty array when sharing is paused, a timer is running, or the user has no squad (the old row is deleted in that case). Error: `Ungültige Standortdaten.` |
| `publish_web_location` | `p_lat`, `p_lng`, `p_accuracy_meters` (default 0) | set of location rows | One-time share from the browser. Same checks as `publish_location`, then sets `source = 'web'`, `updated_at = now()` and `expires_at = now() + 1 hour`. Returns `[]` when sharing is paused or the user has no squad. |
| `delete_my_account` | none | void | Removes all memberships (with owner transfer), location, profile and auth user. Profile picture objects are removed by the web client via the Storage API before this call (direct SQL deletes on `storage.objects` are rejected by Supabase). The client verifies the password first with `signInWithPassword` (re-authentication). |
| `get_squad_members` | none | rows of public profile fields | Caller plus everyone who shares at least one squad. Columns: `id`, `display_name`, `initials`, `avatar_path`, `sharing_mode`, `sharing_precision`, `sharing_paused_until`, `created_at`, `updated_at` — never `email` or `active_squad_ids`. |

All RPCs require a signed-in user; calling them anonymously is denied by
Postgres privileges. Common error message: `Du bist nicht angemeldet.`.

## Row level security (what clients can read)

- **profiles:** direct `SELECT` returns only the own row (`id = auth.uid()`).
  Squad-mates are loaded through `get_squad_members()`, which returns public
  fields only (no `email`, no `active_squad_ids`). Nobody else is visible.
- **squads:** only rows where `auth.uid() = any(member_uids)`. Outsiders and
  anonymous users see nothing, even with the squad code. Joining works only
  through `join_squad`.
- **locations:** own row, or a row where `expires_at > now()`, the row is not
  marked `paused`, the owner's profile is actively sharing (`live`, or `timed`
  with `sharing_paused_until <= now()`), and the owner shares a squad with the
  reader.

Columns without an update grant (`email`, `active_squad_ids`, `created_at`,
`id`) cannot be changed by clients. `authenticated` may update `display_name`,
`sharing_mode`, `sharing_precision`, `sharing_paused_until` and `avatar_path`;
`avatar_path` is validated by the trigger to point into the caller's own uid
folder. `initials` and `updated_at` are always recomputed by a trigger.

## Auth flows (Supabase Auth, email/password)

- **Register:** `signUp` with `email`, `password` and
  `options.data.display_name`. Validate: display name 2–60 characters, password
  at least 8. The profile trigger creates the row. The Supabase project must
  have **Confirm email turned off** (Authentication → Sign In / Providers →
  Email) so sign-up immediately returns a session. If `session` is null, show:
  `Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.`
  If the returned user has an empty `identities` list (or error
  `user_already_exists`), show:
  `Diese E-Mail-Adresse wird bereits verwendet.`
- **Sign in:** `signInWithPassword` with the lowercased, trimmed email.
  Wrong credentials error code `invalid_credentials` → `E-Mail oder Passwort ist falsch.`
- **Google (web):** `signInWithOAuth({ provider: 'google', options: { redirectTo: <web app URL> } })`.
  The browser leaves the app and returns with a session (PKCE code exchange). The
  profile trigger falls back to `raw_user_meta_data.full_name` / `name` for the
  display name. Requires the Google provider in Supabase (see
  `docs/SUPABASE_SETUP.md`, Schritt 3). OAuth-only accounts have no password:
  account deletion skips the password re-authentication and only asks for UI
  confirmation.
- **Password reset:** `resetPasswordForEmail(email)` (web passes
  `redirectTo` = its own page URL). The Supabase Site URL / Redirect URLs must
  point to the web app (see `docs/SUPABASE_SETUP.md`). The web app shows a
  "new password" form when Supabase fires `PASSWORD_RECOVERY` (or the URL has
  `type=recovery`) and calls `updateUser({ password })`. Expired/invalid links
  redirect with `error` / `error_code` (`otp_expired`); the web app then shows
  `Der Link ist ungültig oder abgelaufen. Fordere auf der Anmeldeseite eine neue E-Mail an.`
  Supabase's built-in test mailer only delivers to project team addresses;
  real users need custom SMTP (Authentication → SMTP Settings).
- **Sign out:** `signOut()`.
- **Session observation:** use the SDK's auth state/session stream. The user id
  is `session.user.id` (this is `uid` everywhere).
- **Delete account (apps):** ask for the password, call
  `signInWithPassword(email, password)` to re-authenticate (on failure show
  `Das Passwort ist falsch.`), then call `delete_my_account`, then `signOut`
  locally and clear local data. If the account is already gone, still clear
  local data.
- **Password reset note for apps:** call `resetPasswordForEmail(email)` without
  a redirect; Supabase uses the configured Site URL (the web app hosts the
  reset form).

## Error mapping (recommended)

| Code / condition | German message |
|---|---|
| `invalid_credentials` | `E-Mail oder Passwort ist falsch.` |
| `user_already_exists`, `identities: []` | `Diese E-Mail-Adresse wird bereits verwendet.` |
| `weak_password` | `Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.` |
| `over_request_rate_limit`, HTTP 429 | `Zu viele Versuche. Bitte warte einen Moment.` |
| `email_address_invalid`, `validation_failed` | `Die E-Mail-Adresse ist ungültig.` |
| `email_not_confirmed` | `Bitte bestätige zuerst deine E-Mail-Adresse.` |
| `signup_disabled` | `Die Registrierung ist in Supabase nicht aktiviert.` |
| network / fetch failure | `Keine Netzwerkverbindung. Bitte versuche es erneut.` |
| RPC error whose `message` is one of the German RPC texts above | show the message as-is |
| `permission denied` (42501) or RLS denial | `Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.` |
| `PGRST301`, `JWT expired`, 401 | `Bitte melde dich erneut an.` |
| anything else | `Etwas ist schiefgelaufen. Bitte versuche es erneut.` |

## Client data loading (all clients)

1. Select own profile: `profiles` where `id = uid` (single). This is the only
   way to read `email` and `active_squad_ids`; RLS returns only the own row.
2. `activeSquadIds = profile.active_squad_ids`; if non-empty select
   `squads` where `id in activeSquadIds`.
3. `memberUids` = unique union of all `squads.member_uids` (plus own uid).
4. Call the RPC `get_squad_members` for the public profile fields of all
   squad-mates (ignore/keep the own row from step 1 — the RPC omits `email`
   and `active_squad_ids`). Select `locations` where `uid in memberUids`.
   RLS returns only rows the user may see; members whose location is
   missing/paused simply have `null`.
5. Map rows to the existing client models:
   - Profile: `id → uid`, `display_name → displayName`, `avatar_path → avatarPath`,
     `sharing_mode → sharingMode`, etc. There are **no** `fcmTokens` anymore.
     Build the profile picture URL with the SDK's public-URL helper for the
     `avatars` bucket; when `avatar_path` is null or the image fails to load,
     show the initials.
   - Squad: `id → squadId`, `id → inviteCode`, `name`, `owner_uid → ownerUid`,
     `member_uids → memberUids`, `created_at → createdAt`.
   - Location: column names camelCased (`accuracy_meters → accuracyMeters`,
     `battery_level → batteryLevel`, etc.).
   - Postgres timestamps arrive as ISO-8601 strings (`2026-12-31T12:34:56.789+00:00`).
     Convert them to the platform's existing millisecond `Long` / `TimeInterval` /
     `number` representation (keep all existing status/distance logic unchanged,
     including the 5-minute live window and 2-minute pulse window).

### Realtime

Subscribe to Postgres changes on `public.profiles`, `public.squads` and
`public.locations` (event `*`, no server-side filter needed; RLS limits what
each subscriber receives: `profiles` events reach only the owner, `squads`
and `locations` events reach the relevant squad-mates). On every event,
**reload the directory** using the queries above (debounce ~300 ms). Treat
events only as change hints, never as the data source. Reload at least every
60 seconds as a fallback (this also picks up changes of other members'
profiles such as display name or pause state when no squads/locations event
fires). Unsubscribe when the user signs out.

## Notifications (no remote push)

Remote push (FCM/APNs) is removed. Clients show **local** notifications while
they are running:

- Android: the location foreground service / app keeps a directory subscription
  and posts local notifications for new squad members and stale locations,
  deduplicated in memory/local storage. Taps open `squadspot://squad/{squadId}`
  as before.
- iOS: local notifications (if permission granted) for new members / stale
  locations while the app is active; taps open the squad deep link as before.
- Widgets keep refreshing from the local snapshot exactly as before.

## Web-only rules

The web app (`apps/web`) reads profiles, squads and locations. It calls
`create_squad`, `join_squad`, `rename_squad`, `leave_squad`,
`publish_web_location` (one-time browser share only, never `publish_location`)
and `delete_my_account`. It asks for the browser location only when the user
presses "Standort einmalig teilen" / "Share location once". Display name
updates and profile picture changes go directly to the own `profiles` row
(`display_name`, `avatar_path`). The web app uploads profile pictures to the
`avatars` bucket under its own uid folder (`<uid>/<uuid>.jpg`), deletes the
previous object when the picture is replaced or removed (and before account
deletion), and passes
`avatar_path` to the `avatars` public-URL helper for display. The web app also
has a language switcher (DE/EN), a theme switcher (system/light/dark),
settings and the legal pages `/impressum` and `/datenschutz` (alias
`/datenschutz/impressum`).
