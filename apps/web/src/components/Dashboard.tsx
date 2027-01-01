import { useEffect, useMemo, useState } from 'react';
import { useSquadDirectory } from '../hooks/useSquadDirectory';
import { signOutUser, type User } from '../lib/auth';
import { buildMemberSnapshots } from '../lib/domain';
import { localizeErrorText } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import type { Route } from '../lib/router';
import { BrandMark } from './BrandMark';
import { ErrorBanner, Spinner } from './Feedback';
import { LanguageSwitch, ThemeToggle } from './HeaderControls';
import { MapPanel } from './MapPanel';
import { SettingsDialog } from './SettingsDialog';
import { SquadPanel } from './SquadPanel';

export function Dashboard({
  uid,
  user,
  onNavigate,
}: {
  uid: string;
  user: User;
  onNavigate: (to: Route) => void;
}) {
  const { lang, t } = useI18n();
  const directory = useSquadDirectory(uid);
  const [selectedSquadId, setSelectedSquadId] = useState<string | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { profile, profileLoaded, error, squads, memberUsers, memberLocations, now, reload } =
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
          <LanguageSwitch />
          <ThemeToggle />
          <div className="header-user">
            {profile && (
              <span className="avatar avatar-sm" aria-hidden="true">
                {profile.initials}
              </span>
            )}
            <span className="header-identity">
              <span className="header-name">{profile?.displayName ?? '…'}</span>
              <span className="header-email">{profile?.email || user.email || ''}</span>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSettingsOpen(true)}
            >
              {t('headerSettings')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              {signingOut ? t('headerSigningOut') : t('headerSignOut')}
            </button>
          </div>
        </div>
      </header>

      <div className="workspace">
        <aside className="side-panel">
          {!profileLoaded ? (
            <div className="glass loading-card">
              <Spinner /> <span>{t('loadingProfile')}</span>
            </div>
          ) : (
            <>
              {error && <ErrorBanner message={localizeErrorText(error, lang)} />}
              {!profile && !error && (
                <div className="glass loading-card">
                  <Spinner /> <span>{t('preparingProfile')}</span>
                </div>
              )}
              {profile && (
                <SquadPanel
                  squads={squads}
                  activeSquad={activeSquad}
                  members={members}
                  now={now}
                  selectedUid={selectedUid}
                  onSelectMember={setSelectedUid}
                  onSquadSelected={setSelectedSquadId}
                  onReload={reload}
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

      {settingsOpen && (
        <SettingsDialog
          uid={uid}
          user={user}
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onProfileChanged={reload}
          onNavigate={(to) => {
            setSettingsOpen(false);
            onNavigate(to);
          }}
        />
      )}
    </div>
  );
}
