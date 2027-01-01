import { useEffect, useState, type FormEvent } from 'react';
import {
  filterInviteCodeInput,
  formatBattery,
  formatDistance,
  formatRelativeTime,
  isValidInviteCode,
  statusLabel,
  type MemberSnapshot,
  type Squad,
} from '../lib/domain';
import { errorMessage } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import { shareLocationOnce, type BrowserShareFailure } from '../lib/locationShare';
import { createSquad, joinSquad, leaveSquad, renameSquad } from '../lib/squads';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';

interface SquadPanelProps {
  squads: Squad[];
  activeSquad: Squad | null;
  members: MemberSnapshot[];
  now: number;
  selectedUid: string | null;
  onSelectMember: (uid: string) => void;
  onSquadSelected: (squadId: string) => void;
  onReload: () => void;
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
  squads,
  activeSquad,
  members,
  now,
  selectedUid,
  onSelectMember,
  onSquadSelected,
  onReload,
}: SquadPanelProps) {
  const { lang, t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareInfo, setShareInfo] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameName, setRenameName] = useState('');
  const [renamingBusy, setRenamingBusy] = useState(false);
  const [squadActionError, setSquadActionError] = useState<string | null>(null);
  const [squadActionInfo, setSquadActionInfo] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const activeSquadId = activeSquad?.squadId ?? null;

  useEffect(() => {
    setCopied(false);
    setRenaming(false);
    setShareError(null);
    setShareInfo(null);
    setSquadActionError(null);
    setSquadActionInfo(null);
  }, [activeSquadId]);

  async function handleCopy() {
    if (!activeSquad) return;
    const ok = await copyText(activeSquad.inviteCode);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function shareFailureMessage(failure: BrowserShareFailure | undefined): string {
    switch (failure) {
      case 'unsupported':
        return t('browserShareUnsupported');
      case 'insecure':
        return t('browserShareUnavailable');
      case 'denied':
        return t('browserShareDenied');
      default:
        return t('browserShareFailed');
    }
  }

  async function handleBrowserShare() {
    if (sharing) return;
    setShareError(null);
    setShareInfo(null);
    if (!activeSquad) {
      setShareError(t('browserShareNoSquad'));
      return;
    }
    setSharing(true);
    try {
      const result = await shareLocationOnce();
      if (result.ok) {
        setShareInfo(t('browserShareDone'));
        onReload();
      } else {
        setShareError(shareFailureMessage(result.failure));
      }
    } catch (cause) {
      setShareError(errorMessage(cause, lang));
    } finally {
      setSharing(false);
    }
  }

  async function handleRenameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeSquad || renamingBusy) return;
    setRenamingBusy(true);
    setSquadActionError(null);
    setSquadActionInfo(null);
    try {
      await renameSquad(activeSquad.squadId, renameName);
      setRenaming(false);
      setSquadActionInfo(t('renameSuccess'));
      onReload();
    } catch (cause) {
      setSquadActionError(errorMessage(cause, lang));
    } finally {
      setRenamingBusy(false);
    }
  }

  async function handleLeave() {
    if (!activeSquad || leaving) return;
    const squadName = activeSquad.name || activeSquad.squadId;
    if (!window.confirm(t('leaveConfirm', { name: squadName }))) return;
    setLeaving(true);
    setSquadActionError(null);
    setSquadActionInfo(null);
    try {
      await leaveSquad(activeSquad.squadId);
      setSquadActionInfo(t('leaveSuccess'));
      onReload();
    } catch (cause) {
      setSquadActionError(errorMessage(cause, lang));
    } finally {
      setLeaving(false);
    }
  }

  function memberSubtitle(member: MemberSnapshot): string {
    if (member.status === 'paused') return t('sharingPaused');
    if (member.location?.source === 'browser') {
      return t('onceSharedBy', { name: member.user.displayName });
    }
    if (member.status === 'stale') {
      return member.location
        ? formatRelativeTime(member.location.updatedAt, now, lang)
        : t('noLocation');
    }
    return formatRelativeTime(member.location?.updatedAt ?? null, now, lang);
  }

  const liveCount = members.filter((member) => member.status === 'live').length;
  const memberCountLabel = `${members.length} ${members.length === 1 ? t('memberOne') : t('memberMany')}`;

  return (
    <>
      <section className="glass app-note browser-share-card" aria-label={t('browserShareTitle')}>
        <div className="browser-share-head">
          <span className="app-note-dot" aria-hidden="true" />
          <div>
            <strong>{t('browserShareTitle')}</strong>
            <p>{t('browserShareText')}</p>
          </div>
        </div>
        {shareError && <ErrorBanner message={shareError} />}
        {shareInfo && <InfoBanner message={shareInfo} />}
        <button
          type="button"
          className="btn btn-secondary btn-sm btn-block"
          onClick={handleBrowserShare}
          disabled={sharing || squads.length === 0}
        >
          {sharing ? (
            <>
              <Spinner /> {t('browserShareBusy')}
            </>
          ) : (
            t('browserShareButton')
          )}
        </button>
      </section>

      {squads.length === 0 ? (
        <section className="glass empty-card" aria-label={t('noSquadAria')}>
          <div className="eyebrow">{t('noSquadEyebrow')}</div>
          <h2 className="card-title">{t('noSquadTitle')}</h2>
          <p className="hint">{t('noSquadHint')}</p>
        </section>
      ) : (
        <>
          <section aria-label={t('squadsAria')}>
            <div className="section-head">
              <span className="eyebrow">{t('yourSquadsEyebrow')}</span>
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
                    <div className="eyebrow">{t('selectedSquadEyebrow')}</div>
                    <h2 className="squad-name">{activeSquad.name || activeSquad.squadId}</h2>
                  </div>
                  <div className="squad-meta">
                    {memberCountLabel} · {liveCount} {t('liveLabel')}
                  </div>
                </div>

                <div className="invite-row">
                  <div>
                    <div className="field-label">{t('inviteCodeLabel')}</div>
                    <div className="invite-code" aria-label={`${t('inviteCodeLabel')} ${activeSquad.inviteCode}`}>
                      {activeSquad.inviteCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCopy}
                    aria-live="polite"
                  >
                    {copied ? t('copied') : t('copyCode')}
                  </button>
                </div>
                <p className="hint">{t('inviteHint')}</p>

                {squadActionError && <ErrorBanner message={squadActionError} />}
                {squadActionInfo && <InfoBanner message={squadActionInfo} />}

                {renaming ? (
                  <form className="rename-form" onSubmit={handleRenameSubmit} noValidate>
                    <label className="field">
                      <span className="field-label">{t('renameLabel')}</span>
                      <input
                        type="text"
                        name="renameSquad"
                        value={renameName}
                        maxLength={60}
                        onChange={(event) => setRenameName(event.target.value)}
                        disabled={renamingBusy}
                      />
                    </label>
                    <div className="squad-card-actions">
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={renamingBusy}
                      >
                        {t('renameSave')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setRenaming(false)}
                        disabled={renamingBusy}
                      >
                        {t('renameCancel')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="squad-card-actions">
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => {
                        setRenameName(activeSquad.name);
                        setRenaming(true);
                        setSquadActionError(null);
                        setSquadActionInfo(null);
                      }}
                      disabled={leaving}
                    >
                      {t('renameButton')}
                    </button>
                    <button
                      type="button"
                      className="text-btn danger-text"
                      onClick={handleLeave}
                      disabled={leaving}
                    >
                      {leaving ? t('busy') : t('leaveButton')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="members-section" aria-label={t('membersAria')}>
            <div className="section-head">
              <span className="eyebrow">{t('membersEyebrow')}</span>
              <span className="section-count">{members.length}</span>
            </div>
            {members.length === 0 ? (
              <p className="muted">{t('noMembers')}</p>
            ) : (
              <ul className="member-list">
                {members.map((member) => {
                  const selected = member.user.uid === selectedUid;
                  const isBrowserShare =
                    member.status !== 'paused' && member.location?.source === 'browser';
                  return (
                    <li key={member.user.uid}>
                      <button
                        type="button"
                        className={`member-row${selected ? ' is-selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => onSelectMember(member.user.uid)}
                      >
                        <span className="avatar-wrap">
                          <span
                            className={`avatar${member.status === 'paused' ? ' is-muted' : ''}`}
                            aria-hidden="true"
                          >
                            {member.user.initials}
                          </span>
                          <span className={`status-dot status-${member.status}`} aria-hidden="true" />
                        </span>
                        <span className="member-main">
                          <span className="member-name">
                            {member.user.displayName}
                            {member.isSelf ? t('youSuffix') : ''}
                            {isBrowserShare ? (
                              <span className="browser-badge">WEB</span>
                            ) : null}
                          </span>
                          <span className="member-sub">
                            {memberSubtitle(member)}
                            <span className="sr-only">
                              {' '}
                              · {t('statusSr')}: {statusLabel(member.status, lang)}
                            </span>
                          </span>
                        </span>
                        <span className="member-side">
                          <span className="member-distance">
                            {member.isSelf ? t('you') : formatDistance(member.distanceMeters, lang)}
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

      <SquadForms onSelected={onSquadSelected} onReload={onReload} />
    </>
  );
}

function SquadForms({
  onSelected,
  onReload,
}: {
  onSelected: (squadId: string) => void;
  onReload: () => void;
}) {
  const { lang, t } = useI18n();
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
      setError(t('errSquadNameRequired'));
      setInfo(null);
      return;
    }
    setPending('create');
    setError(null);
    setInfo(null);
    try {
      const squad = await createSquad(trimmed);
      setName('');
      setInfo(t('infoSquadCreated', { name: squad.name, code: squad.inviteCode }));
      onSelected(squad.squadId);
      onReload();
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
      setError(errorMessage({ message: 'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).' }, lang));
      setInfo(null);
      return;
    }
    setPending('join');
    setError(null);
    setInfo(null);
    try {
      const squad = await joinSquad(normalized);
      setCode('');
      setInfo(t('infoSquadJoined', { name: squad.name }));
      onSelected(squad.squadId);
      onReload();
    } catch (cause) {
      setError(errorMessage(cause, lang));
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="actions-section" aria-label={t('actionsAria')}>
      <div className="section-head">
        <span className="eyebrow">{t('actionsEyebrow')}</span>
      </div>
      {error && <ErrorBanner message={error} />}
      {info && <InfoBanner message={info} />}

      <form className="glass form-card" onSubmit={handleCreate} noValidate>
        <h3 className="card-title">{t('createTitle')}</h3>
        <p className="hint">{t('createHint')}</p>
        <label className="field">
          <span className="field-label">{t('squadNameLabel')}</span>
          <input
            type="text"
            name="squadName"
            placeholder={t('squadNamePlaceholder')}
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
              <Spinner /> {t('creating')}
            </>
          ) : (
            t('createButton')
          )}
        </button>
      </form>

      <form className="glass form-card" onSubmit={handleJoin} noValidate>
        <h3 className="card-title">{t('joinTitle')}</h3>
        <label className="field">
          <span className="field-label">{t('inviteCodeLabel')}</span>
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
              <Spinner /> {t('joining')}
            </>
          ) : (
            t('joinButton')
          )}
        </button>
      </form>
    </section>
  );
}
