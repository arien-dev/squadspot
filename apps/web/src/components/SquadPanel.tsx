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
import { useI18n, type MessageKey } from '../lib/i18n';
import { requestBrowserLocation, shareLocationOnce } from '../lib/location';
import { createSquad, joinSquad, leaveSquad, renameSquad } from '../lib/squads';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';

interface SquadPanelProps {
  uid: string;
  squads: Squad[];
  activeSquad: Squad | null;
  members: MemberSnapshot[];
  now: number;
  selectedUid: string | null;
  onSelectMember: (uid: string) => void;
  onSquadSelected: (squadId: string) => void;
  onRefresh: () => void;
}

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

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

function memberSubtitle(
  member: MemberSnapshot,
  now: number,
  lang: 'de' | 'en',
  t: Translate,
): string {
  if (member.status === 'paused') return t('members.paused');
  if (member.location?.sharedOnce) {
    return t('members.sharedOnceBy', { name: member.user.displayName });
  }
  if (member.status === 'stale') {
    return member.location
      ? formatRelativeTime(member.location.updatedAt, now, lang)
      : t('members.noLocation');
  }
  return formatRelativeTime(member.location?.updatedAt ?? null, now, lang);
}

export function SquadPanel({
  squads,
  activeSquad,
  members,
  now,
  selectedUid,
  onSelectMember,
  onSquadSelected,
  onRefresh,
}: SquadPanelProps) {
  const { lang, t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [squadInfo, setSquadInfo] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [onceError, setOnceError] = useState<string | null>(null);
  const [onceInfo, setOnceInfo] = useState<string | null>(null);
  const activeSquadId = activeSquad?.squadId ?? null;

  useEffect(() => {
    setCopied(false);
    setRenaming(false);
    setRenameValue(activeSquad?.name ?? '');
    setConfirmLeave(false);
    setSquadError(null);
    setSquadInfo(null);
    // Reset only when the active squad changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (!activeSquad || renameBusy) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setSquadError(t('forms.nameRequired'));
      setSquadInfo(null);
      return;
    }
    setRenameBusy(true);
    setSquadError(null);
    setSquadInfo(null);
    try {
      await renameSquad(activeSquad.squadId, trimmed);
      setRenaming(false);
      setSquadInfo(t('squad.renamed'));
      onRefresh();
    } catch (cause) {
      setSquadError(errorMessage(cause, lang));
    } finally {
      setRenameBusy(false);
    }
  }

  async function handleLeave() {
    if (!activeSquad || leaveBusy) return;
    setLeaveBusy(true);
    setSquadError(null);
    setSquadInfo(null);
    try {
      await leaveSquad(activeSquad.squadId);
      setConfirmLeave(false);
      setSquadInfo(t('squad.leaveDone'));
      onRefresh();
    } catch (cause) {
      setSquadError(errorMessage(cause, lang));
    } finally {
      setLeaveBusy(false);
    }
  }

  async function handleShareOnce() {
    if (!activeSquad || locating) return;
    setLocating(true);
    setOnceError(null);
    setOnceInfo(null);
    try {
      const position = await requestBrowserLocation();
      await shareLocationOnce(position);
      setOnceInfo(t('once.success'));
      onRefresh();
    } catch (cause) {
      setOnceError(errorMessage(cause, lang));
    } finally {
      setLocating(false);
    }
  }

  const liveCount = members.filter((member) => member.status === 'live').length;

  return (
    <>
      <aside className="glass app-note">
        <span className="app-note-dot" aria-hidden="true" />
        <p>
          <strong>{t('squad.noteTitle')}</strong> {t('squad.noteBody')}
        </p>
      </aside>

      {squads.length === 0 ? (
        <section className="glass empty-card" aria-label={t('squad.noSquadEyebrow')}>
          <div className="eyebrow">{t('squad.noSquadEyebrow')}</div>
          <h2 className="card-title">{t('squad.noSquadTitle')}</h2>
          <p className="hint">{t('squad.noSquadHint')}</p>
        </section>
      ) : (
        <>
          <section aria-label={t('squad.yourSquads')}>
            <div className="section-head">
              <span className="eyebrow">{t('squad.yourSquads')}</span>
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
                    {members.length}{' '}
                    {members.length === 1 ? t('squad.member') : t('squad.members')} · {liveCount}{' '}
                    {t('squad.live')}
                  </div>
                </div>

                <div className="invite-row">
                  <div>
                    <div className="field-label">{t('squad.inviteCode')}</div>
                    <div className="invite-code" aria-label={`${t('squad.inviteCode')} ${activeSquad.inviteCode}`}>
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

                {squadError && <ErrorBanner message={squadError} />}
                {squadInfo && <InfoBanner message={squadInfo} />}

                {renaming ? (
                  <form className="settings-form" onSubmit={handleRename} noValidate>
                    <label className="field">
                      <span className="field-label">{t('forms.nameLabel')}</span>
                      <input
                        type="text"
                        name="renameSquad"
                        placeholder={t('squad.renamePlaceholder')}
                        value={renameValue}
                        onChange={(event) => {
                          setRenameValue(event.target.value.slice(0, 60));
                          setSquadError(null);
                        }}
                        maxLength={60}
                        disabled={renameBusy}
                      />
                    </label>
                    <div className="row-actions">
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={renameBusy}
                      >
                        {renameBusy ? (
                          <>
                            <Spinner /> {t('squad.renameBusy')}
                          </>
                        ) : (
                          t('squad.renameSave')
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setRenaming(false);
                          setRenameValue(activeSquad.name);
                          setSquadError(null);
                        }}
                        disabled={renameBusy}
                      >
                        {t('squad.leaveCancel')}
                      </button>
                    </div>
                  </form>
                ) : confirmLeave ? (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={handleLeave}
                      disabled={leaveBusy}
                    >
                      {leaveBusy ? (
                        <>
                          <Spinner /> {t('squad.leaveBusy')}
                        </>
                      ) : (
                        t('squad.leaveConfirm')
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirmLeave(false)}
                      disabled={leaveBusy}
                    >
                      {t('squad.leaveCancel')}
                    </button>
                  </div>
                ) : (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setRenameValue(activeSquad.name);
                        setRenaming(true);
                        setConfirmLeave(false);
                        setSquadError(null);
                      }}
                    >
                      {t('squad.rename')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setConfirmLeave(true);
                        setRenaming(false);
                        setSquadError(null);
                      }}
                    >
                      {t('squad.leave')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="glass squad-card share-once-card" aria-label={t('once.title')}>
            <div>
              <div className="eyebrow">{t('once.title')}</div>
              <p className="hint">{t('once.hint')}</p>
            </div>
            {onceError && <ErrorBanner message={onceError} />}
            {onceInfo && <InfoBanner message={onceInfo} />}
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handleShareOnce}
              disabled={locating || !activeSquad}
            >
              {locating ? (
                <>
                  <Spinner /> {t('once.locating')}
                </>
              ) : (
                t('once.button')
              )}
            </button>
          </section>

          <section className="members-section" aria-label={t('members.title')}>
            <div className="section-head">
              <span className="eyebrow">{t('members.title')}</span>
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
                            {member.isSelf ? ` · ${t('members.you')}` : ''}
                          </span>
                          <span className="member-sub">
                            {memberSubtitle(member, now, lang, t)}
                            <span className="sr-only">
                              {' '}
                              · {t('members.status')}: {statusLabel(member.status, lang)}
                            </span>
                          </span>
                        </span>
                        <span className="member-side">
                          <span className="member-distance">
                            {member.isSelf ? t('members.self') : formatDistance(member.distanceMeters, lang)}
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

function SquadForms({ onSelected }: { onSelected: (squadId: string) => void }) {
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
      setError(t('forms.nameRequired'));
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
      setError(t('err.inviteCode'));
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
    <section className="actions-section" aria-label={t('forms.title')}>
      <div className="section-head">
        <span className="eyebrow">{t('forms.title')}</span>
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
            t('forms.create')
          )}
        </button>
      </form>

      <form className="glass form-card" onSubmit={handleJoin} noValidate>
        <h3 className="card-title">{t('forms.joinTitle')}</h3>
        <label className="field">
          <span className="field-label">{t('forms.joinLabel')}</span>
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
            t('forms.join')
          )}
        </button>
      </form>
    </section>
  );
}
