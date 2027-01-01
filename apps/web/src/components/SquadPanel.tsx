import { useEffect, useState, type FormEvent } from 'react';
import {
  formatBattery,
  formatDistance,
  formatRelativeTime,
  filterInviteCodeInput,
  isValidInviteCode,
  statusLabel,
  type MemberSnapshot,
  type Squad,
} from '../lib/domain';
import { errorMessage } from '../lib/errors';
import type { MessageKey } from '../lib/i18n';
import {
  BrowserLocationError,
  detectBrowserEnvironment,
  shareLocationOnceFromBrowser,
} from '../lib/location';
import { usePreferences } from '../lib/preferences';
import { createSquad, joinSquad, leaveSquad, renameSquad } from '../lib/squads';
import { Avatar } from './Avatar';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';

interface SquadPanelProps {
  ownUid: string;
  squads: Squad[];
  activeSquad: Squad | null;
  members: MemberSnapshot[];
  now: number;
  selectedUid: string | null;
  onSelectMember: (uid: string) => void;
  onSquadSelected: (squadId: string) => void;
  onRefresh: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Clipboard API can be unavailable (permissions, insecure origin).
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

export function SquadPanel({
  ownUid,
  squads,
  activeSquad,
  members,
  now,
  selectedUid,
  onSelectMember,
  onSquadSelected,
  onRefresh,
}: SquadPanelProps) {
  const { lang, t } = usePreferences();
  const [copied, setCopied] = useState(false);
  const [actionMode, setActionMode] = useState<'none' | 'rename' | 'leave'>('none');
  const [renameName, setRenameName] = useState('');
  const [pending, setPending] = useState<'rename' | 'leave' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const activeSquadId = activeSquad?.squadId ?? null;

  useEffect(() => {
    setCopied(false);
    setActionMode('none');
    setActionError(null);
    setActionInfo(null);
  }, [activeSquadId]);

  async function handleCopy() {
    if (!activeSquad) return;
    const ok = await copyText(activeSquad.inviteCode);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeSquad || pending) return;
    const trimmed = renameName.trim();
    if (!trimmed) {
      setActionError(t('forms.errName'));
      return;
    }
    setPending('rename');
    setActionError(null);
    try {
      await renameSquad(activeSquad.squadId, trimmed);
      setActionMode('none');
      setActionInfo(t('squad.renamed'));
      onRefresh();
    } catch (cause) {
      setActionError(errorMessage(cause, lang));
    } finally {
      setPending(null);
    }
  }

  async function handleLeave() {
    if (!activeSquad || pending) return;
    setPending('leave');
    setActionError(null);
    try {
      await leaveSquad(activeSquad.squadId);
      setActionMode('none');
      setActionInfo(t('squad.left'));
      onRefresh();
    } catch (cause) {
      setActionError(errorMessage(cause, lang));
    } finally {
      setPending(null);
    }
  }

  function subtitleOf(member: MemberSnapshot): string {
    if (member.status === 'paused') return t('members.paused');
    if (
      member.location &&
      member.location.source === 'web' &&
      member.location.expiresAt > now
    ) {
      return `${t('share.browserBy', { name: member.user.displayName })} · ${formatRelativeTime(
        member.location.updatedAt,
        now,
        lang,
      )}`;
    }
    if (member.status === 'stale') {
      return member.location
        ? formatRelativeTime(member.location.updatedAt, now, lang)
        : t('members.noLocation');
    }
    return formatRelativeTime(member.location?.updatedAt ?? null, now, lang);
  }

  const liveCount = members.filter((member) => member.status === 'live').length;

  return (
    <>
      <aside className="glass app-note">
        <span className="app-note-dot" aria-hidden="true" />
        <p>
          <strong>{t('note.headline')}</strong> {t('note.body')}
        </p>
      </aside>

      <ShareOnceCard onShared={onRefresh} />

      {squads.length === 0 ? (
        <section className="glass empty-card" aria-label={t('empty.eyebrow')}>
          <div className="eyebrow">{t('empty.eyebrow')}</div>
          <h2 className="card-title">{t('empty.title')}</h2>
          <p className="hint">{t('empty.hint')}</p>
        </section>
      ) : (
        <>
          <section aria-label={t('forms.squadsAria')}>
            <div className="section-head">
              <span className="eyebrow">{t('squads.eyebrow')}</span>
              <span className="section-count">{squads.length}</span>
            </div>
            <div className="pill-group squads-pills">
              {squads.map((squad) => (
                <button
                  key={squad.squadId}
                  type="button"
                  className={`pill${squad.squadId === activeSquadId ? ' is-active' : ''}`}
                  aria-pressed={squad.squadId === activeSquadId}
                  onClick={() => onSquadSelected(squad.squadId)}
                >
                  {squad.name || squad.squadId}
                </button>
              ))}
            </div>

            {activeSquad && (
              <div className="glass squad-card">
                <div className="squad-card-head">
                  <div>
                    <div className="eyebrow">{t('squad.selected')}</div>
                    <h2 className="squad-name">{activeSquad.name || activeSquad.squadId}</h2>
                  </div>
                  <div className="squad-meta">
                    {members.length === 1
                      ? t('squad.memberCount', { count: members.length })
                      : t('squad.memberCountPlural', { count: members.length })}{' '}
                    · {t('squad.liveCount', { count: liveCount })}
                  </div>
                </div>

                <div className="invite-row">
                  <div>
                    <div className="field-label">{t('squad.inviteCode')}</div>
                    <div
                      className="invite-code"
                      aria-label={t('squad.inviteCodeAria', { code: activeSquad.inviteCode })}
                    >
                      {activeSquad.inviteCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCopy}
                    aria-live="polite"
                  >
                    {copied ? t('squad.copied') : t('squad.copy')}
                  </button>
                </div>
                <p className="hint">{t('squad.hint')}</p>

                {actionError && <ErrorBanner message={actionError} />}
                {actionInfo && <InfoBanner message={actionInfo} />}

                {actionMode === 'none' && (
                  <div className="squad-actions">
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => {
                        setRenameName(activeSquad.name);
                        setActionError(null);
                        setActionInfo(null);
                        setActionMode('rename');
                      }}
                    >
                      {t('squad.rename')}
                    </button>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => {
                        setActionError(null);
                        setActionInfo(null);
                        setActionMode('leave');
                      }}
                    >
                      {t('squad.leave')}
                    </button>
                  </div>
                )}

                {actionMode === 'rename' && (
                  <form className="squad-inline-form" onSubmit={handleRename} noValidate>
                    <label className="field">
                      <span className="field-label">{t('squad.renameLabel')}</span>
                      <input
                        type="text"
                        name="renameSquad"
                        value={renameName}
                        onChange={(event) => {
                          setRenameName(event.target.value.slice(0, 60));
                          setActionError(null);
                        }}
                        maxLength={60}
                        disabled={pending !== null}
                      />
                    </label>
                    <div className="squad-actions">
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={pending !== null}
                      >
                        {pending === 'rename' ? (
                          <>
                            <Spinner /> {t('common.working')}
                          </>
                        ) : (
                          t('common.save')
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setActionMode('none')}
                        disabled={pending !== null}
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </form>
                )}

                {actionMode === 'leave' && (
                  <div className="confirm-box">
                    <p className="confirm-text">{t('squad.leaveConfirm')}</p>
                    {activeSquad.ownerUid === ownUid && (
                      <p className="hint">{t('squad.ownerNote')}</p>
                    )}
                    <div className="squad-actions">
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={handleLeave}
                        disabled={pending !== null}
                      >
                        {pending === 'leave' ? (
                          <>
                            <Spinner /> {t('common.working')}
                          </>
                        ) : (
                          t('squad.leaveYes')
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setActionMode('none')}
                        disabled={pending !== null}
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="members-section" aria-label={t('forms.membersAria')}>
            <div className="section-head">
              <span className="eyebrow">{t('members.eyebrow')}</span>
              <span className="section-count">{members.length}</span>
            </div>
            {members.length === 0 ? (
              <p className="muted">{t('members.empty')}</p>
            ) : (
              <ul className="member-list">
                {members.map((member) => {
                  const selected = member.user.uid === selectedUid;
                  return (
                    <li key={member.user.uid}>
                      <button
                        type="button"
                        className={`member-row${selected ? ' is-selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => onSelectMember(member.user.uid)}
                      >
                        <span className="avatar-wrap">
                          <Avatar
                            initials={member.user.initials}
                            avatarPath={member.user.avatarPath}
                            muted={member.status === 'paused'}
                          />
                          <span className={`status-dot status-${member.status}`} aria-hidden="true" />
                        </span>
                        <span className="member-main">
                          <span className="member-name">
                            {member.user.displayName}
                            {member.isSelf ? t('members.you') : ''}
                          </span>
                          <span className="member-sub">
                            {subtitleOf(member)}
                            <span className="sr-only">
                              {' '}
                              · {t('members.status', { status: statusLabel(member.status, lang) })}
                            </span>
                          </span>
                        </span>
                        <span className="member-side">
                          <span className="member-distance">
                            {member.isSelf
                              ? t('members.youShort')
                              : formatDistance(member.distanceMeters, lang)}
                          </span>
                          {member.status !== 'paused' && member.location && (
                            <span className="member-battery">
                              {formatBattery(
                                member.location.batteryLevel,
                                member.location.isCharging,
                                lang,
                              )}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <SquadForms onSelected={onSquadSelected} />
    </>
  );
}

interface ShareErrorState {
  message: string;
  help?: string;
  openDirect?: boolean;
}

/** Share the browser location once; disabled state is local to this card. */
function ShareOnceCard({ onShared }: { onShared: () => void }) {
  const { lang, t } = usePreferences();
  const [sharing, setSharing] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<ShareErrorState | null>(null);
  const [environment] = useState(detectBrowserEnvironment);

  function handleShare() {
    if (sharing) return;
    setSharing(true);
    setInfo(null);
    setError(null);
    // shareLocationOnceFromBrowser() starts navigator.geolocation synchronously,
    // directly inside this tap/click gesture. iOS/iPadOS Safari only shows the
    // location dialog for requests that start inside the user gesture.
    void shareLocationOnceFromBrowser()
      .then((fix) => {
        if (fix) {
          setInfo(t('share.success'));
          onShared();
        } else {
          setError({ message: t('share.unavailable') });
        }
      })
      .catch((cause: unknown) => {
        if (cause instanceof BrowserLocationError) {
          setError(describeShareError(cause, environment, t));
        } else {
          setError({ message: errorMessage(cause, lang) });
        }
      })
      .finally(() => setSharing(false));
  }

  const directUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <section className="glass share-card" aria-label={t('share.eyebrow')}>
      <div className="eyebrow">{t('share.eyebrow')}</div>
      <h3 className="card-title">{t('share.title')}</h3>
      <p className="hint">{t('share.body')}</p>
      {environment.isEmbedded && (
        <>
          <p className="hint">{t('share.embeddedHint')}</p>
          <a className="btn btn-secondary btn-block" href={directUrl} target="_blank" rel="noopener noreferrer">
            {t('share.openDirect')}
          </a>
        </>
      )}
      {environment.isAppleMobile && environment.isStandalone && (
        <p className="hint">{t('share.standaloneHint')}</p>
      )}
      {error && <ErrorBanner message={error.message} />}
      {error?.help && <p className="hint share-help">{error.help}</p>}
      {error?.openDirect && !environment.isEmbedded && (
        <a className="btn btn-secondary btn-block" href={directUrl} target="_blank" rel="noopener noreferrer">
          {t('share.openDirect')}
        </a>
      )}
      {info && <InfoBanner message={info} />}
      <button type="button" className="btn btn-primary btn-block" onClick={handleShare} disabled={sharing}>
        {sharing ? (
          <>
            <Spinner /> {t('share.working')}
          </>
        ) : (
          t('share.button')
        )}
      </button>
      {sharing && <p className="hint share-waiting">{t('share.waitingHint')}</p>}
    </section>
  );
}

function describeShareError(
  cause: BrowserLocationError,
  environment: ReturnType<typeof detectBrowserEnvironment>,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): ShareErrorState {
  switch (cause.code) {
    case 'denied':
      return {
        message: t('share.denied'),
        help: environment.isAppleMobile ? t('share.iosHelp') : undefined,
      };
    case 'timeout':
      return {
        message: t('share.timeout'),
        help: environment.isAppleMobile ? t('share.iosHelp') : undefined,
      };
    case 'stalled':
      return {
        message: t('share.stalled'),
        help: environment.isAppleMobile ? t('share.iosHelp') : undefined,
      };
    case 'embedded':
      return { message: t('share.embedded'), openDirect: true };
    case 'insecure':
      return { message: t('share.insecure') };
    case 'unsupported':
      return { message: t('share.unsupported') };
    default:
      return { message: t('share.unavailableGeo') };
  }
}

function SquadForms({ onSelected }: { onSelected: (squadId: string) => void }) {
  const { lang, t } = usePreferences();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('forms.errName'));
      setInfo(null);
      return;
    }
    setPending('create');
    setError(null);
    setInfo(null);
    try {
      const squad = await createSquad(trimmed);
      setName('');
      setInfo(t('forms.created', { name: squad.name, code: squad.inviteCode }));
      onSelected(squad.squadId);
    } catch (cause) {
      setError(errorMessage(cause, lang));
    } finally {
      setPending(null);
    }
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const normalized = filterInviteCodeInput(code);
    if (!isValidInviteCode(normalized)) {
      setError(t('forms.errCode'));
      setInfo(null);
      return;
    }
    setPending('join');
    setError(null);
    setInfo(null);
    try {
      const squad = await joinSquad(normalized);
      setCode('');
      setInfo(t('forms.joined', { name: squad.name }));
      onSelected(squad.squadId);
    } catch (cause) {
      setError(errorMessage(cause, lang));
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="actions-section" aria-label={t('forms.actionsAria')}>
      <div className="section-head">
        <span className="eyebrow">{t('forms.eyebrow')}</span>
      </div>
      {error && <ErrorBanner message={error} />}
      {info && <InfoBanner message={info} />}

      <form className="glass form-card" onSubmit={handleCreate} noValidate>
        <h3 className="card-title">{t('forms.createTitle')}</h3>
        <p className="hint">{t('forms.createHint')}</p>
        <label className="field">
          <span className="field-label">{t('forms.nameLabel')}</span>
          <input
            type="text"
            name="squadName"
            placeholder={t('forms.namePlaceholder')}
            value={name}
            onChange={(event) => {
              setName(event.target.value.slice(0, 60));
              setError(null);
            }}
            maxLength={60}
            disabled={pending !== null}
          />
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={pending !== null}>
          {pending === 'create' ? (
            <>
              <Spinner /> {t('forms.creating')}
            </>
          ) : (
            t('forms.createBtn')
          )}
        </button>
      </form>

      <form className="glass form-card" onSubmit={handleJoin} noValidate>
        <h3 className="card-title">{t('forms.joinTitle')}</h3>
        <label className="field">
          <span className="field-label">{t('forms.codeLabel')}</span>
          <input
            className="mono-input"
            type="text"
            name="inviteCode"
            placeholder="ABC123"
            value={code}
            onChange={(event) => {
              setCode(filterInviteCodeInput(event.target.value));
              setError(null);
            }}
            maxLength={6}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            disabled={pending !== null}
          />
        </label>
        <button type="submit" className="btn btn-secondary btn-block" disabled={pending !== null}>
          {pending === 'join' ? (
            <>
              <Spinner /> {t('forms.joining')}
            </>
          ) : (
            t('forms.joinBtn')
          )}
        </button>
      </form>
    </section>
  );
}
