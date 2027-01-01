/**
 * Shared domain logic for the web client. Mirrors the Android and iOS
 * implementations and the Supabase contract in shared/supabase/SCHEMA.md.
 */

import { translate, type Lang } from './i18n';

export type SharingMode = 'live' | 'paused' | 'timed';
export type LocationSource = 'app' | 'web';
export type SharingPrecision = 'precise' | 'coarse';
export type MemberStatus = 'live' | 'stale' | 'paused';

export interface UserProfile {
  uid: string;
  displayName: string;
  initials: string;
  /** Storage path in the "avatars" bucket, or null when only initials are shown. */
  avatarPath: string | null;
  email: string;
  sharingMode: SharingMode;
  sharingPrecision: SharingPrecision;
  sharingPausedUntil: number | null;
  activeSquadIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Squad {
  squadId: string;
  name: string;
  inviteCode: string;
  ownerUid: string;
  memberUids: string[];
  createdAt: number;
}

export interface LocationFix {
  uid: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedMps: number | null;
  heading: number | null;
  batteryLevel: number;
  isCharging: boolean;
  precision: SharingPrecision;
  sharingMode: SharingMode;
  updatedAt: number;
  expiresAt: number;
  squadIds: string[];
  /** 'web' when the location was shared once from the browser. */
  source: LocationSource;
}

export interface MemberSnapshot {
  user: UserProfile;
  location: LocationFix | null;
  status: MemberStatus;
  isSelf: boolean;
  isFresh: boolean;
  distanceMeters: number | null;
  position: { lat: number; lng: number } | null;
}

export const LIVE_STATUS_WINDOW_MS = 5 * 60 * 1000;
export const FRESH_PULSE_WINDOW_MS = 2 * 60 * 1000;
export const MAX_SQUADS_PER_USER = 30;
export const MAX_SQUAD_MEMBERS = 50;
export const INVITE_CODE_LENGTH = 6;
export const INVITE_CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

type Data = Record<string, unknown> | undefined;

export function generateInviteCode(
  pick: (max: number) => number = (max) => {
    const buffer = new Uint32Array(1);
    const limit = Math.floor(0x1_0000_0000 / max) * max;
    let value = 0;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  },
): string {
  let code = '';
  for (let index = 0; index < INVITE_CODE_LENGTH; index += 1) {
    code += INVITE_CODE_ALPHABET[pick(INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function filterInviteCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, INVITE_CODE_LENGTH);
}

export function isValidInviteCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function initialsFromDisplayName(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const raw =
    words.length === 1
      ? words[0].slice(0, 2)
      : words
          .slice(0, 2)
          .map((word) => word[0])
          .join('');
  return raw.toUpperCase().slice(0, 2);
}

export function isSharingActive(profile: UserProfile, now: number): boolean {
  switch (profile.sharingMode) {
    case 'live':
      return true;
    case 'paused':
      return false;
    case 'timed':
      return profile.sharingPausedUntil === null || profile.sharingPausedUntil <= now;
  }
}

export function resolveMemberStatus(
  user: UserProfile,
  location: LocationFix | null,
  now: number,
): MemberStatus {
  if (!isSharingActive(user, now)) return 'paused';
  if (!location) return 'stale';
  if (location.expiresAt <= now) return 'stale';
  if (location.sharingMode === 'paused') return 'paused';
  if (now - location.updatedAt > LIVE_STATUS_WINDOW_MS) return 'stale';
  return 'live';
}

export function isFresh(location: LocationFix | null, now: number): boolean {
  if (!location) return false;
  const age = now - location.updatedAt;
  return age >= 0 && age <= FRESH_PULSE_WINDOW_MS;
}

const EARTH_RADIUS_METERS = 6_371_000;

export function distanceMeters(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const phi1 = toRadians(from.lat);
  const phi2 = toRadians(to.lat);
  const deltaPhi = toRadians(to.lat - from.lat);
  const deltaLambda = toRadians(to.lng - from.lng);
  const a =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(clamped));
}

export function formatRelativeTime(timestampMs: number | null, now: number, lang: Lang = 'de'): string {
  if (timestampMs === null || timestampMs <= 0) return translate(lang, 'time.none');
  const minutes = Math.floor(Math.max(0, now - timestampMs) / 60_000);
  if (minutes < 1) return translate(lang, 'time.now');
  if (minutes < 60) return translate(lang, 'time.minutes', { count: minutes });
  if (minutes < 24 * 60) return translate(lang, 'time.hours', { count: Math.floor(minutes / 60) });
  return translate(lang, 'time.days', { count: Math.floor(minutes / (24 * 60)) });
}

export function formatDistance(meters: number | null, lang: Lang = 'de'): string {
  if (meters === null) return '–';
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = (meters / 1000).toFixed(1);
  return `${lang === 'en' ? km : km.replace('.', ',')} km`;
}

export function formatBattery(level: number | null, isCharging: boolean, lang: Lang = 'de'): string {
  if (level === null) return '–';
  return isCharging ? translate(lang, 'battery.charging', { level }) : `${level} %`;
}

export function statusLabel(status: MemberStatus, lang: Lang = 'de'): string {
  switch (status) {
    case 'live':
      return translate(lang, 'status.live');
    case 'stale':
      return translate(lang, 'status.stale');
    case 'paused':
      return translate(lang, 'status.paused');
  }
}

// ---------------------------------------------------------------------------
// Supabase row mapping (PostgREST rows use snake_case and ISO-8601 timestamps)
// ---------------------------------------------------------------------------

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function optionalNum(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function millis(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function toSharingMode(value: unknown): SharingMode {
  return value === 'paused' || value === 'timed' ? value : 'live';
}

function toSharingPrecision(value: unknown): SharingPrecision {
  return value === 'coarse' ? 'coarse' : 'precise';
}

export function mapUser(uid: string, data: Data): UserProfile {
  const displayName = str(data?.display_name).trim() || 'Unbekannt';
  return {
    uid: str(data?.id, uid),
    displayName,
    initials: str(data?.initials).slice(0, 2) || initialsFromDisplayName(displayName),
    avatarPath: str(data?.avatar_path).trim() || null,
    email: str(data?.email),
    sharingMode: toSharingMode(data?.sharing_mode),
    sharingPrecision: toSharingPrecision(data?.sharing_precision),
    sharingPausedUntil: millis(data?.sharing_paused_until),
    activeSquadIds: stringList(data?.active_squad_ids),
    createdAt: millis(data?.created_at) ?? 0,
    updatedAt: millis(data?.updated_at) ?? 0,
  };
}

export function mapSquad(squadId: string, data: Data): Squad {
  const id = str(data?.id, squadId);
  return {
    squadId: id,
    name: str(data?.name),
    // The squad id is also the invite code; there is no separate column.
    inviteCode: id,
    ownerUid: str(data?.owner_uid),
    memberUids: stringList(data?.member_uids),
    createdAt: millis(data?.created_at) ?? 0,
  };
}

export function mapLocation(uid: string, data: Data): LocationFix {
  const battery = Math.min(100, Math.max(0, Math.trunc(num(data?.battery_level))));
  return {
    uid: str(data?.uid, uid),
    lat: num(data?.lat),
    lng: num(data?.lng),
    accuracyMeters: num(data?.accuracy_meters),
    speedMps: optionalNum(data?.speed_mps),
    heading: optionalNum(data?.heading),
    batteryLevel: battery,
    isCharging: data?.is_charging === true,
    precision: toSharingPrecision(data?.precision),
    sharingMode: toSharingMode(data?.sharing_mode),
    updatedAt: millis(data?.updated_at) ?? 0,
    expiresAt: millis(data?.expires_at) ?? 0,
    squadIds: stringList(data?.squad_ids),
    source: data?.source === 'web' ? 'web' : 'app',
  };
}

// ---------------------------------------------------------------------------
// Member snapshots
// ---------------------------------------------------------------------------

export function buildMemberSnapshots(
  squad: Squad | null,
  users: Record<string, UserProfile | undefined>,
  locations: Record<string, LocationFix | null | undefined>,
  ownUid: string,
  now: number,
): MemberSnapshot[] {
  if (!squad) return [];

  const ownUser = users[ownUid];
  const ownLocation = ownUser ? (locations[ownUid] ?? null) : null;
  const ownActive = ownUser ? isSharingActive(ownUser, now) : false;
  const ownFix = ownActive && ownLocation && ownLocation.expiresAt > now ? ownLocation : null;

  const snapshots: MemberSnapshot[] = [];
  for (const memberUid of squad.memberUids) {
    const user = users[memberUid];
    if (!user) continue;
    const location = locations[memberUid] ?? null;
    const status = resolveMemberStatus(user, location, now);
    const isSelf = memberUid === ownUid;
    const position =
      location && status !== 'paused' && location.expiresAt > now
        ? { lat: location.lat, lng: location.lng }
        : null;

    let distance: number | null = null;
    if (!isSelf && ownFix && position && status !== 'paused') {
      distance = distanceMeters({ lat: ownFix.lat, lng: ownFix.lng }, position);
    }

    snapshots.push({
      user,
      location,
      status,
      isSelf,
      isFresh: status === 'live' && isFresh(location, now),
      distanceMeters: distance,
      position,
    });
  }

  snapshots.sort(compareSnapshots);
  return snapshots;
}

function compareSnapshots(left: MemberSnapshot, right: MemberSnapshot): number {
  if (left.isSelf !== right.isSelf) return left.isSelf ? -1 : 1;
  const leftPaused = left.status === 'paused';
  const rightPaused = right.status === 'paused';
  if (leftPaused !== rightPaused) return leftPaused ? 1 : -1;
  const leftLive = left.status === 'live';
  const rightLive = right.status === 'live';
  if (leftLive !== rightLive) return leftLive ? -1 : 1;
  const leftDistance = left.distanceMeters ?? Number.POSITIVE_INFINITY;
  const rightDistance = right.distanceMeters ?? Number.POSITIVE_INFINITY;
  if (leftDistance !== rightDistance) return leftDistance < rightDistance ? -1 : 1;
  return left.user.displayName.localeCompare(right.user.displayName, 'de', {
    sensitivity: 'base',
  });
}
