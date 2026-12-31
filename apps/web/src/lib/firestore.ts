import type { User } from 'firebase/auth';
import {
  arrayUnion,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  MAX_SQUAD_MEMBERS,
  MAX_SQUADS_PER_USER,
  generateInviteCode,
  initialsFromDisplayName,
  isValidInviteCode,
  mapSquad,
  mapUser,
  normalizeInviteCode,
  type Squad,
} from './domain';
import { UserFacingError } from './errors';
import { db } from './firebase';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/** Profile document fields required by the Firestore rules on create. */
export function newProfileFields(uid: string, displayName: string, email: string) {
  return {
    uid,
    displayName,
    initials: initialsFromDisplayName(displayName),
    email,
    fcmTokens: [] as string[],
    sharingMode: 'live',
    sharingPrecision: 'precise',
    sharingPausedUntil: null,
    activeSquadIds: [] as string[],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

const profileCreations = new Map<string, Promise<void>>();

/**
 * Writes users/{uid} exactly once per uid. Registration and the signed-in
 * bootstrap share this promise, so the document is never written twice
 * (a second setDoc would be an update with a new createdAt and is denied).
 */
export function createProfileOnce(uid: string, displayName: string, email: string): Promise<void> {
  const existing = profileCreations.get(uid);
  if (existing) return existing;
  const task = setDoc(doc(db, 'users', uid), newProfileFields(uid, displayName, email)).finally(() => {
    profileCreations.delete(uid);
  });
  profileCreations.set(uid, task);
  return task;
}

function fallbackDisplayName(user: User): string {
  const email = user.email ?? '';
  const localPart = email.split('@')[0]?.trim() ?? '';
  const fromAuth = (user.displayName ?? '').trim();
  return (fromAuth || localPart || 'Unbekannt').slice(0, 60);
}

/**
 * Ensures a signed-in user has a profile document. Mobile apps write it during
 * registration; this covers accounts that only exist in Firebase Auth.
 */
export function ensureUserProfile(user: User): Promise<void> {
  const inFlight = profileCreations.get(user.uid);
  if (inFlight) return inFlight;
  const email = user.email ?? '';
  return (async () => {
    const reference = doc(db, 'users', user.uid);
    const snapshot = await getDoc(reference);
    if (snapshot.exists()) return;
    await createProfileOnce(user.uid, fallbackDisplayName(user), email);
  })();
}

export async function createSquad(uid: string, rawName: string): Promise<Squad> {
  const name = rawName.trim();
  if (name.length < 1 || name.length > 60) {
    throw new UserFacingError('Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.');
  }

  const profileRef = doc(db, 'users', uid);
  const profileSnap = await getDoc(profileRef);
  if (!profileSnap.exists()) {
    throw new UserFacingError('Dein Profil konnte nicht geladen werden.');
  }
  const profile = mapUser(profileSnap.id, profileSnap.data());
  if (profile.activeSquadIds.length >= MAX_SQUADS_PER_USER) {
    throw new UserFacingError('Du bist bereits in zu vielen Squads.');
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateInviteCode();
    const batch = writeBatch(db);
    batch.set(doc(db, 'squads', code), {
      squadId: code,
      name,
      inviteCode: code,
      ownerUid: uid,
      memberUids: [uid],
      createdAt: serverTimestamp(),
    });
    batch.update(profileRef, {
      activeSquadIds: arrayUnion(code),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      return {
        squadId: code,
        name,
        inviteCode: code,
        ownerUid: uid,
        memberUids: [uid],
        createdAt: Date.now(),
      };
    } catch (error) {
      // A collision with an existing invite code is rejected by the
      // create-only rule. Retry with a fresh random code.
      lastError = error;
      await delay(120);
    }
  }
  throw lastError ?? new UserFacingError('Squad konnte nicht erstellt werden.');
}

export async function joinSquad(uid: string, rawCode: string): Promise<Squad> {
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCode(code)) {
    throw new UserFacingError('Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).');
  }

  const squadRef = doc(db, 'squads', code);
  const squadSnap = await getDoc(squadRef);
  if (!squadSnap.exists()) {
    throw new UserFacingError('Kein Squad mit diesem Code gefunden.');
  }
  const squad = mapSquad(squadSnap.id, squadSnap.data());

  const profileRef = doc(db, 'users', uid);
  const profileSnap = await getDoc(profileRef);
  if (!profileSnap.exists()) {
    throw new UserFacingError('Dein Profil konnte nicht geladen werden.');
  }
  const profile = mapUser(profileSnap.id, profileSnap.data());
  const alreadyMember = squad.memberUids.includes(uid);
  const alreadyActive = profile.activeSquadIds.includes(code);

  if (!alreadyActive && profile.activeSquadIds.length >= MAX_SQUADS_PER_USER) {
    throw new UserFacingError('Du bist bereits in zu vielen Squads.');
  }
  if (alreadyMember && alreadyActive) return squad;
  if (!alreadyMember && squad.memberUids.length >= MAX_SQUAD_MEMBERS) {
    throw new UserFacingError('Dieser Squad ist voll.');
  }

  const batch = writeBatch(db);
  if (!alreadyMember) {
    batch.update(squadRef, { memberUids: arrayUnion(uid) });
  }
  if (!alreadyActive) {
    batch.update(profileRef, {
      activeSquadIds: arrayUnion(code),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return { ...squad, memberUids: alreadyMember ? squad.memberUids : [...squad.memberUids, uid] };
}
