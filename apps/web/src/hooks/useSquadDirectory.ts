import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  mapLocation,
  mapSquad,
  mapUser,
  type LocationFix,
  type Squad,
  type UserProfile,
} from '../lib/domain';
import { errorMessage } from '../lib/errors';
import { supabase } from '../lib/supabase';

export interface SquadDirectoryState {
  profile: UserProfile | null;
  profileLoaded: boolean;
  error: string | null;
  squads: Squad[];
  memberUsers: Record<string, UserProfile | undefined>;
  memberLocations: Record<string, LocationFix | null | undefined>;
  now: number;
  /** Triggers an immediate reload (for example after sharing or renaming). */
  refresh: () => void;
}

const TICK_MS = 30_000;
const RELOAD_DEBOUNCE_MS = 300;
const FALLBACK_RELOAD_MS = 60_000;
const PROFILE_RETRY_MS = 1_500;
const PROFILE_RETRY_LIMIT = 4;

type Row = Record<string, unknown>;

function rowsOf(value: unknown): Row[] {
  return Array.isArray(value) ? (value as Row[]) : [];
}

/**
 * Real-time data source for the signed-in user. Loads own profile, squads,
 * member profiles (via get_squad_members) and visible locations (row level
 * security filters rows the user may not see) and reloads when Supabase
 * Realtime reports a change. Mirrors SquadDirectory (iOS) and
 * SquadRepository (Android).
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
  const reloadRef = useRef<() => void>(() => {});

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let profileAttempts = 0;
    let reloadTimer: number | null = null;
    let reloadInFlight = false;
    let reloadQueued = false;

    setProfile(null);
    setProfileLoaded(false);
    setError(null);
    setSquadsById({});
    setMemberUsers({});
    setMemberLocations({});

    const scheduleReload = (delay: number = RELOAD_DEBOUNCE_MS) => {
      if (cancelled || reloadTimer !== null) return;
      reloadTimer = window.setTimeout(() => {
        reloadTimer = null;
        void load();
      }, delay);
    };
    reloadRef.current = () => scheduleReload(0);

    async function load(): Promise<void> {
      if (cancelled) return;
      // Events that arrive during a reload trigger exactly one follow-up reload.
      if (reloadInFlight) {
        reloadQueued = true;
        return;
      }
      reloadInFlight = true;
      try {
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', uid)
          .maybeSingle();
        if (profileError) throw profileError;
        if (cancelled) return;

        if (!profileData) {
          // The sign-up trigger normally creates the profile synchronously.
          // Retry briefly before surfacing an error.
          profileAttempts += 1;
          if (profileAttempts < PROFILE_RETRY_LIMIT) {
            setProfileLoaded(false);
            scheduleReload(PROFILE_RETRY_MS);
          } else {
            setProfileLoaded(true);
            setProfile(null);
            setError('Dein Profil konnte nicht geladen werden. Bitte melde dich neu an.');
          }
          return;
        }

        profileAttempts = 0;
        const ownProfile = mapUser(uid, profileData as Row);
        setProfile(ownProfile);
        setProfileLoaded(true);

        const activeIds = ownProfile.activeSquadIds;
        if (activeIds.length === 0) {
          setSquadsById({});
          setMemberUsers({ [uid]: ownProfile });
          setMemberLocations({});
          setError(null);
          return;
        }

        const { data: squadsData, error: squadsError } = await supabase
          .from('squads')
          .select('*')
          .in('id', activeIds);
        if (squadsError) throw squadsError;
        if (cancelled) return;

        const squads = rowsOf(squadsData)
          .map((row) => mapSquad(String(row.id ?? ''), row))
          .filter((squad) => squad.squadId.length > 0);
        const memberUids = Array.from(
          new Set([uid, ...squads.flatMap((squad) => squad.memberUids)]),
        ).sort();

        // Profiles are readable only by their owner; squad-mates (public fields
        // only, never email or active_squad_ids) come from this RPC.
        const [membersResult, locationsResult] = await Promise.all([
          supabase.rpc('get_squad_members'),
          supabase.from('locations').select('*').in('uid', memberUids),
        ]);
        if (membersResult.error) throw membersResult.error;
        if (locationsResult.error) throw locationsResult.error;
        if (cancelled) return;

        const nextUsers: Record<string, UserProfile | undefined> = { [uid]: ownProfile };
        for (const row of rowsOf(membersResult.data)) {
          const memberUid = String(row.id);
          // Keep the own profile from the direct select (it has email and
          // active_squad_ids; the RPC row does not).
          if (memberUid === uid) continue;
          nextUsers[memberUid] = mapUser(memberUid, row);
        }

        const nextLocations: Record<string, LocationFix | null | undefined> = {};
        for (const row of rowsOf(locationsResult.data)) {
          const memberUid = String(row.uid);
          nextLocations[memberUid] = mapLocation(memberUid, row);
        }

        const nextSquads: Record<string, Squad> = {};
        for (const squad of squads) nextSquads[squad.squadId] = squad;

        setSquadsById(nextSquads);
        setMemberUsers(nextUsers);
        setMemberLocations(nextLocations);
        setError(null);
      } catch (cause) {
        if (!cancelled) {
          setProfileLoaded(true);
          setError(errorMessage(cause));
        }
      } finally {
        reloadInFlight = false;
        if (reloadQueued && !cancelled) {
          reloadQueued = false;
          scheduleReload(0);
        }
      }
    }

    void load();
    const fallback = window.setInterval(() => {
      void load();
    }, FALLBACK_RELOAD_MS);

    // Realtime only signals "something changed"; the reload queries above
    // remain the source of truth. RLS limits events to rows we may read.
    const channel = supabase.channel(
      `squadspot-directory:${uid}:${Math.random().toString(36).slice(2)}`,
    );
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () =>
      scheduleReload(),
    );
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'squads' }, () =>
      scheduleReload(),
    );
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'locations' }, () =>
      scheduleReload(),
    );
    channel.subscribe();

    return () => {
      cancelled = true;
      reloadRef.current = () => {};
      if (reloadTimer !== null) window.clearTimeout(reloadTimer);
      window.clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [uid]);

  const refresh = useCallback(() => reloadRef.current(), []);

  const squads = useMemo(() => {
    return Object.values(squadsById).sort((left, right) =>
      left.name.localeCompare(right.name, 'de', { sensitivity: 'base' }),
    );
  }, [squadsById]);

  return {
    profile,
    profileLoaded,
    error,
    squads,
    memberUsers,
    memberLocations,
    now,
    refresh,
  };
}
