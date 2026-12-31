import { useEffect, useMemo, useState } from 'react';
import { useSquadDirectory } from '../hooks/useSquadDirectory';
import { signOutUser } from '../lib/auth';
import { buildMemberSnapshots } from '../lib/domain';
import { BrandMark } from './BrandMark';
import { ErrorBanner, Spinner } from './Feedback';
import { MapPanel } from './MapPanel';
import { SquadPanel } from './SquadPanel';

export function Dashboard({ uid, email }: { uid: string; email: string | null }) {
  const directory = useSquadDirectory(uid);
  const [selectedSquadId, setSelectedSquadId] = useState<string | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const { profile, profileLoaded, error, squads, memberUsers, memberLocations, now } = directory;

  const activeSquad =
    squads.find((squad) => squad.squadId === selectedSquadId) ?? squads[0] ?? null;
  const activeSquadId = activeSquad?.squadId ?? null;

  useEffect(() => {
    setSelectedUid(null);
  }, [activeSquadId]);

  const members = useMemo(
    () => buildMemberSnapshots(activeSquad, memberUsers, memberLocations, uid, now),
    [activeSquad, memberUsers, memberLocations, uid, now],
  );

  const liveCount = members.filter((member) => member.status === 'live').length;

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOutUser();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <BrandMark compact />
        <div className="header-user">
          {profile && (
            <span className="avatar avatar-sm" aria-hidden="true">
              {profile.initials}
            </span>
          )}
          <span className="header-identity">
            <span className="header-name">{profile?.displayName ?? '…'}</span>
            <span className="header-email">{profile?.email || email || ''}</span>
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? 'Wird abgemeldet…' : 'Abmelden'}
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="side-panel">
          {!profileLoaded ? (
            <div className="glass loading-card">
              <Spinner /> <span>Profil wird geladen…</span>
            </div>
          ) : (
            <>
              {error && <ErrorBanner message={error} />}
              {!profile && !error && (
                <div className="glass loading-card">
                  <Spinner /> <span>Profil wird vorbereitet…</span>
                </div>
              )}
              {profile && (
                <SquadPanel
                  uid={uid}
                  squads={squads}
                  activeSquad={activeSquad}
                  members={members}
                  now={now}
                  selectedUid={selectedUid}
                  onSelectMember={setSelectedUid}
                  onSquadSelected={setSelectedSquadId}
                />
              )}
            </>
          )}
        </aside>

        <MapPanel
          hasSquad={squads.length > 0}
          squadId={activeSquadId}
          squadName={activeSquad?.name ?? null}
          members={members}
          memberCount={members.length}
          liveCount={liveCount}
          selectedUid={selectedUid}
          onSelectMember={setSelectedUid}
        />
      </div>
    </div>
  );
}
