/**
 * Pure helper functions for the SquadSpot FCM sender backend.
 *
 * This file has no Firebase imports so the unit tests run without emulators.
 * Field names and semantics match shared/firestore/SCHEMA.md.
 */

export interface TimestampLike {
  toMillis(): number;
}

export interface ProfileData {
  displayName?: unknown;
  fcmTokens?: unknown;
  sharingMode?: unknown;
  sharingPausedUntil?: unknown;
  activeSquadIds?: unknown;
}

export interface SquadData {
  name?: unknown;
  inviteCode?: unknown;
  ownerUid?: unknown;
  memberUids?: unknown;
}

export interface LocationData {
  updatedAt?: unknown;
  expiresAt?: unknown;
  sharingMode?: unknown;
}

export interface NotificationContent {
  title: string;
  body: string;
  data: Record<string, string>;
}

/** FCM allows at most 500 registration tokens per multicast request. */
export const FCM_TOKEN_LIMIT = 500;

/**
 * The clients show a member as "stale" after 5 minutes without an update.
 * The backend waits a little longer before it sends a push, so short network
 * hiccups do not produce notifications.
 */
export const STALE_AFTER_MINUTES = 10;

/** FCM error codes that mean a registration token can never be used again. */
export const INVALID_TOKEN_CODES: ReadonlySet<string> = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
]);

export function memberUidsOf(data: SquadData | undefined | null): string[] {
  if (!data || !Array.isArray(data.memberUids)) return [];
  return data.memberUids.filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}

export function newMemberUids(before: string[], after: string[]): string[] {
  const previous = new Set(before);
  return after.filter((uid) => !previous.has(uid));
}

export function fcmTokensOf(profile: ProfileData | undefined | null): string[] {
  if (!profile || !Array.isArray(profile.fcmTokens)) return [];
  return profile.fcmTokens.filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}

export function displayNameOf(profile: ProfileData | undefined | null): string {
  const name =
    profile && typeof profile.displayName === "string" ? profile.displayName.trim() : "";
  return name.length > 0 ? name.slice(0, 60) : "Ein Mitglied";
}

export function squadNameOf(squad: SquadData | undefined | null): string {
  const name = squad && typeof squad.name === "string" ? squad.name.trim() : "";
  return name.length > 0 ? name.slice(0, 60) : "Squad";
}

function toMillis(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    const candidate = (value as TimestampLike).toMillis;
    if (typeof candidate === "function") {
      try {
        const millis = candidate.call(value);
        return Number.isFinite(millis) ? millis : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** True while a member actively shares according to users/{uid}. */
export function isSharingActiveAt(
  profile: ProfileData | undefined | null,
  nowMs: number,
): boolean {
  if (!profile) return false;
  if (profile.sharingMode === "paused") return false;
  if (profile.sharingMode === "timed") {
    const until = toMillis(profile.sharingPausedUntil);
    return until === null || until <= nowMs;
  }
  return true;
}

export function locationUpdatedAtMs(location: LocationData | undefined | null): number | null {
  if (!location) return null;
  return toMillis(location.updatedAt);
}

/**
 * Returns the age in whole minutes when a location is stale, otherwise null.
 * Missing, paused, expired or fresh locations are never stale.
 */
export function staleLocationMinutes(
  location: LocationData | undefined | null,
  nowMs: number,
  thresholdMinutes: number = STALE_AFTER_MINUTES,
): number | null {
  if (!location || location.sharingMode === "paused") return null;
  const expiresAt = toMillis(location.expiresAt);
  if (expiresAt !== null && expiresAt <= nowMs) return null;
  const updatedAt = toMillis(location.updatedAt);
  if (updatedAt === null) return null;
  const ageMs = nowMs - updatedAt;
  if (ageMs < thresholdMinutes * 60_000) return null;
  return Math.floor(ageMs / 60_000);
}

export function memberJoinedNotification(
  squadId: string,
  squadName: string,
  joinerNames: string[],
): NotificationContent {
  const names = joinerNames.length > 0 ? joinerNames.join(", ") : "Ein neues Mitglied";
  const plural = joinerNames.length > 1;
  const title = plural ? "Neue Mitglieder" : "Neues Mitglied";
  const body = plural
    ? `${names} sind „${squadName}“ beigetreten.`
    : `${names} ist „${squadName}“ beigetreten.`;
  return {
    title,
    body,
    data: { type: "squad_member_joined", squadId, title, body },
  };
}

export function staleLocationNotification(
  squadId: string,
  memberUid: string,
  memberName: string,
  minutes: number,
): NotificationContent {
  const title = "Standort veraltet";
  const body = `Von ${memberName} gibt es seit ${minutes} Min. kein Update.`;
  return {
    title,
    body,
    data: { type: "squad_location_stale", squadId, memberUid, title, body },
  };
}

export function squadInviteNotification(
  squadId: string,
  inviteCode: string,
  squadName: string,
  inviterName: string,
): NotificationContent {
  const title = "Squad-Einladung";
  const body = `${inviterName} hat dich in den Squad „${squadName}“ eingeladen.`;
  return {
    title,
    body,
    data: { type: "squad_invite", squadId, inviteCode, title, body },
  };
}

export function chunk<T>(items: T[], size: number = FCM_TOKEN_LIMIT): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}
