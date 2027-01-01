import { useEffect, useMemo, useState } from 'react';
import { useSquadDirectory } from '../hooks/useSquadDirectory';
import { hasEmailLogin, signOutUser } from '../lib/auth';
import { buildMemberSnapshots } from '../lib/domain';
import { localizeMessage } from '../lib/errors';
import { usePreferences } from '../lib/preferences';
import { isSettingsPath, navigate, SETTINGS_PATH, usePath } from '../lib/router';
import type { User } from '../lib/auth';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { ErrorBanner, Spinner } from './Feedback';
import { MapPanel } from './MapPanel';
import { ThemeToggleButton } from './PreferencesControls';
import { SettingsView } from './SettingsView';
import { SquadPanel } from './SquadPanel';

export function Dashboard({ uid, email, user }: { uid: string; email: string | null; user: User }) {
  const { lang, t } = usePreferences();
  const directory = useSquadDirectory(uid);
  const [selectedSquadId, setSelectedSquadId] = useState<string | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const path = usePath();

  const {
    profile,
    profileLoaded,
    error,
    squads,
    memberUsers,
    memberLocations,
    now,
    refresh,
  } = directory;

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

  const ownLocation = memberLocations[uid] ?? null;
  const ownWebShare =
    profile && ownLocation && ownLocation.source === 'web' && ownLocation.expiresAt > now
      ? { name: profile.displayName, updatedAt: ownLocation.updatedAt }
      : null;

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

  if (isSettingsPath(path)) {
    return (
      <SettingsView
        uid={uid}
        email={profile?.email || email || null}
        hasEmailLogin={hasEmailLogin(user)}
        displayName={profile?.displayName ?? ''}
        avatarPath={profile?.avatarPath ?? null}
        onProfileChanged={refresh}
        onBack={() => navigate('/', true)}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <BrandMark compact />
        <div className="header-user">
          {profile && (
            <Avatar initials={profile.initials} avatarPath={profile.avatarPath} size="sm" />
          )}
          <span className="header-identity">
            <span className="header-name">{profile?.displayName ?? '…'}</span>
            <span className="header-email">{profile?.email || email || ''}</span>
          </span>
          <ThemeToggleButton />
          <button
            type="button"
            className="icon-btn"
            onClick={() => navigate(SETTINGS_PATH)}
            aria-label={t('header.settings')}
            title={t('header.settings')}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.07-.98l2.11-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.61-.22l-2.49 1a7.3 7.3 0 0 0-1.69-.98l-.38-2.65a.5.5 0 0 0-.49-.42h-4a.5.5 0 0 0-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1a.5.5 0 0 0-.61.22l-2 3.46a.5.5 0 0 0 .12.64l2.11 1.65c-.04.32-.07.64-.07.98s.03.66.07.98l-2.11 1.65a.5.5 0 0 0-.12.64l2 3.46a.5.5 0 0 0 .61.22l2.49-1c.52.39 1.08.73 1.69.98l.38 2.65a.5.5 0 0 0 .49.42h4a.5.5 0 0 0 .49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1a.5.5 0 0 0 .61-.22l2-3.46a.5.5 0 0 0-.12-.64l-2.11-1.65ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
              />
            </svg>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? t('header.signingOut') : t('header.signOut')}
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="side-panel">
          {!profileLoaded ? (
            <div className="glass loading-card">
              <Spinner /> <span>{t('dashboard.loadingProfile')}</span>
            </div>
          ) : (
            <>
              {error && <ErrorBanner message={localizeMessage(error, lang)} />}
              {!profile && !error && (
                <div className="glass loading-card">
                  <Spinner /> <span>{t('dashboard.preparingProfile')}</span>
                </div>
              )}
              {profile && (
                <SquadPanel
                  ownUid={uid}
                  squads={squads}
                  activeSquad={activeSquad}
                  members={members}
                  now={now}
                  selectedUid={selectedUid}
                  onSelectMember={setSelectedUid}
                  onSquadSelected={setSelectedSquadId}
                  onRefresh={refresh}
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
          ownWebShare={ownWebShare}
        />
      </div>
    </div>
  );
}
