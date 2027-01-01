import { useEffect, useMemo, useState } from 'react';
import { useSquadDirectory } from '../hooks/useSquadDirectory';
import { signOutUser } from '../lib/auth';
import { buildMemberSnapshots } from '../lib/domain';
import { useI18n } from '../lib/i18n';
import { useRouter } from '../lib/router';
import { BrandMark } from './BrandMark';
import { ErrorBanner, Spinner } from './Feedback';
import { MapPanel } from './MapPanel';
import { SettingsView } from './SettingsView';
import { SquadPanel } from './SquadPanel';
import { TopControls } from './TopControls';

function isSettingsPath(path: string): boolean {
  return path === '/settings' || path === '/einstellungen';
}

export function Dashboard({ uid, email }: { uid: string; email: string | null }) {
  const { lang, t } = useI18n();
  const { path, navigate } = useRouter();
  const directory = useSquadDirectory(uid, lang);
  const [selectedSquadId, setSelectedSquadId] = useState<string | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const { profile, profileLoaded, error, squads, memberUsers, memberLocations, now, refresh } =
    directory;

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
  const settingsOpen = isSettingsPath(path);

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
        <div className="header-actions">
          <TopControls />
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
              aria-label={settingsOpen ? t('nav.backToMap') : t('nav.settings')}
              title={settingsOpen ? t('nav.backToMap') : t('nav.settings')}
              onClick={() => navigate(settingsOpen ? '/' : '/settings')}
            >
              <span aria-hidden="true">{settingsOpen ? '←' : '⚙'}</span>
              <span className="hide-sm">
                {settingsOpen ? t('nav.backToMap') : t('nav.settings')}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label={t('dash.signOut')}
              title={t('dash.signOut')}
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <span aria-hidden="true">↪</span>
              <span className="hide-sm">
                {signingOut ? t('dash.signingOut') : t('dash.signOut')}
              </span>
            </button>
          </div>
        </div>
      </header>

      {settingsOpen ? (
        <SettingsView
          uid={uid}
          email={profile?.email || email}
          displayName={profile?.displayName ?? ''}
          onNameUpdated={refresh}
          onBack={() => navigate('/')}
        />
      ) : (
        <div className="workspace">
          <aside className="side-panel">
            {!profileLoaded ? (
              <div className="glass loading-card">
                <Spinner /> <span>{t('dash.loadingProfile')}</span>
              </div>
            ) : (
              <>
                {error && <ErrorBanner message={error} />}
                {!profile && !error && (
                  <div className="glass loading-card">
                    <Spinner /> <span>{t('dash.preparingProfile')}</span>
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
          />
        </div>
      )}
    </div>
  );
}
