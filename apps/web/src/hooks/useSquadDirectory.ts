import { onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { doc } from 'firebase/firestore';
import {
  isSharingActive,
  mapLocation,
  mapSquad,
  mapUser,
  type LocationFix,
  type Squad,
  type UserProfile,
} from '../lib/domain';
import { errorMessage } from '../lib/errors';
import { auth, db } from '../lib/firebase';
import { ensureUserProfile } from '../lib/firestore';

export interface SquadDirectoryState {
  profile: UserProfile | null;
  profileLoaded: boolean;
  error: string | null;
  squads: Squad[];
  memberUsers: Record<string, UserProfile | undefined>;
  memberLocations: Record<string, LocationFix | null | undefined>;
  now: number;
}

const TICK_MS = 30_000;

/**
 * Real-time data source for the signed-in user. Every document is fetched by
 * ID; there are no collection queries, so the Firestore rules can validate
 * each request. Mirrors SquadDirectory (iOS) and SquadRepository (Android).
 */
export function useSquadDirectory(uid: string): SquadDirectoryState {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [squadsById, setSquadsById] = useState<Record<string, Squad>>({});
  const [memberUsers, setMemberUsers] = useState<Record<string, UserProfile | undefined>>({});
  const [memberLocations, setMemberLocations] = useState<
    Record<string, LocationFix | null | undefined>
  >({});

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Own profile listener; creates the profile once if the account has none yet.
  useEffect(() => {
    setProfile(null);
    setProfileLoaded(false);
    setError(null);
    setSquadsById({});
    setMemberUsers({});
    setMemberLocations({});
    let bootstrapAttempted = false;

    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        setProfileLoaded(true);
        if (snapshot.exists()) {
          setProfile(mapUser(snapshot.id, snapshot.data()));
          return;
        }
        setProfile(null);
        if (!bootstrapAttempted) {
          bootstrapAttempted = true;
          const current = auth.currentUser;
          if (current && current.uid === uid) {
            ensureUserProfile(current).catch((cause) => setError(errorMessage(cause)));
          }
        }
      },
      (cause) => {
        setProfileLoaded(true);
        setError(errorMessage(cause));
      },
    );
    return () => unsubscribe();
  }, [uid]);

  // Squads listed in the own profile.
  const activeSquadKey = (profile?.activeSquadIds ?? []).join('|');
  useEffect(() => {
    const ids = activeSquadKey ? activeSquadKey.split('|') : [];
    const wanted = new Set(ids);

    setSquadsById((previous) => {
      const entries = Object.entries(previous);
      if (entries.every(([id]) => wanted.has(id))) return previous;
      const next: Record<string, Squad> = {};
      for (const [id, squad] of entries) {
        if (wanted.has(id)) next[id] = squad;
      }
      return next;
    });

    if (ids.length === 0) return;
    const unsubscribes = ids.map((squadId) =>
      onSnapshot(
        doc(db, 'squads', squadId),
        (snapshot) => {
          setSquadsById((previous) => {
            const next = { ...previous };
            if (snapshot.exists()) {
              next[squadId] = mapSquad(snapshot.id, snapshot.data());
            } else {
              delete next[squadId];
            }
            return next;
          });
        },
        () => {
          // A squad that was just left can be unreadable. Drop it locally; the
          // profile listener decides which IDs are still active.
          setSquadsById((previous) => {
            const next = { ...previous };
            delete next[squadId];
            return next;
          });
        },
      ),
    );
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }, [activeSquadKey]);

  const squads = useMemo(() => {
    return Object.values(squadsById).sort((left, right) =>
      left.name.localeCompare(right.name, 'de', { sensitivity: 'base' }),
    );
  }, [squadsById]);

  // Profiles of all members in the visible squads.
  const memberUids = useMemo(
    () => Array.from(new Set(squads.flatMap((squad) => squad.memberUids))).sort(),
    [squads],
  );
  const memberKey = memberUids.join('|');
  useEffect(() => {
    const ids = memberKey ? memberKey.split('|') : [];
    const wanted = new Set(ids);
    setMemberUsers((previous) => {
      const keys = Object.keys(previous);
      if (keys.every((key) => wanted.has(key))) return previous;
      const next: Record<string, UserProfile | undefined> = {};
      for (const key of keys) {
        if (wanted.has(key)) next[key] = previous[key];
      }
      return next;
    });
    if (ids.length === 0) return;
    const unsubscribes = ids.map((memberUid) =>
      onSnapshot(
        doc(db, 'users', memberUid),
        (snapshot) => {
          setMemberUsers((previous) => {
            const next = { ...previous };
            if (snapshot.exists()) {
              next[memberUid] = mapUser(snapshot.id, snapshot.data());
            } else {
              delete next[memberUid];
            }
            return next;
          });
        },
        () => {
          setMemberUsers((previous) => {
            const next = { ...previous };
            delete next[memberUid];
            return next;
          });
        },
      ),
    );
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }, [memberKey]);

  // Locations are only readable while the member shares actively (or for the
  // own document). Paused members are skipped; the status becomes "paused".
  const locationPlan = useMemo(() => {
    return memberUids
      .map((memberUid) => {
        const user = memberUsers[memberUid];
        const active = memberUid === uid || (user ? isSharingActive(user, now) : false);
        return `${memberUid}:${active ? '1' : '0'}`;
      })
      .join('|');
  }, [memberUids, memberUsers, now, uid]);

  useEffect(() => {
    const plan = locationPlan
      ? locationPlan.split('|').map((entry) => {
          const separator = entry.lastIndexOf(':');
          return {
            uid: entry.slice(0, separator),
            active: entry.slice(separator + 1) === '1',
          };
        })
      : [];
    const activeIds = new Set(plan.filter((item) => item.active).map((item) => item.uid));

    setMemberLocations((previous) => {
      const keys = Object.keys(previous);
      if (keys.every((key) => activeIds.has(key))) return previous;
      const next: Record<string, LocationFix | null | undefined> = {};
      for (const key of keys) {
        if (activeIds.has(key)) next[key] = previous[key];
      }
      return next;
    });

    const targets = plan.filter((item) => item.active);
    if (targets.length === 0) return;
    const unsubscribes = targets.map(({ uid: memberUid }) =>
      onSnapshot(
        doc(db, 'locations', memberUid),
        (snapshot) => {
          setMemberLocations((previous) => ({
            ...previous,
            [memberUid]: snapshot.exists() ? mapLocation(snapshot.id, snapshot.data()) : null,
          }));
        },
        () => {
          // Rules hide a member's location while paused or expired. Show the
          // status from the profile instead of surfacing an error.
          setMemberLocations((previous) => ({ ...previous, [memberUid]: null }));
        },
      ),
    );
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }, [locationPlan]);

  return {
    profile,
    profileLoaded,
    error,
    squads,
    memberUsers,
    memberLocations,
    now,
  };
}
