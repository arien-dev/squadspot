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
import { createSquad, joinSquad } from '../lib/firestore';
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

function memberSubtitle(member: MemberSnapshot, now: number): string {
  if (member.status === 'paused') return 'Teilen pausiert';
  if (member.status === 'stale') {
    return member.location ? formatRelativeTime(member.location.updatedAt, now) : 'Kein Standort';
  }
  return formatRelativeTime(member.location?.updatedAt ?? null, now);
}

export function SquadPanel({
  uid,
  squads,
  activeSquad,
  members,
  now,
  selectedUid,
  onSelectMember,
  onSquadSelected,
}: SquadPanelProps) {
  const [copied, setCopied] = useState(false);
  const activeSquadId = activeSquad?.squadId ?? null;

  useEffect(() => {
    setCopied(false);
  }, [activeSquadId]);

  async function handleCopy() {
    if (!activeSquad) return;
    const ok = await copyText(activeSquad.inviteCode);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  const liveCount = members.filter((member) => member.status === 'live').length;

  return (
    <>
      <aside className="glass app-note">
        <span className="app-note-dot" aria-hidden="true" />
        <p>
          <strong>Standort teilen geht nur in der App.</strong> Öffne SquadSpot auf deinem
          Smartphone, um deinen Standort zu teilen. Hier siehst du die Standorte deines Squads.
        </p>
      </aside>

      {squads.length === 0 ? (
        <section className="glass empty-card" aria-label="Kein Squad">
          <div className="eyebrow">KEIN SQUAD</div>
          <h2 className="card-title">Du bist noch in keinem Squad.</h2>
          <p className="hint">
            Erstelle einen Squad oder tritt mit einem 6-stelligen Invite-Code bei. Deinen Standort
            teilst du danach in der SquadSpot-App auf dem Smartphone.
          </p>
        </section>
      ) : (
        <>
          <section aria-label="Deine Squads">
            <div className="section-head">
              <span className="eyebrow">DEINE SQUADS</span>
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
                    <div className="eyebrow">AUSGEWÄHLTER SQUAD</div>
                    <h2 className="squad-name">{activeSquad.name || activeSquad.squadId}</h2>
                  </div>
                  <div className="squad-meta">
                    {members.length} {members.length === 1 ? 'Mitglied' : 'Mitglieder'} ·{' '}
                    {liveCount} live
                  </div>
                </div>

                <div className="invite-row">
                  <div>
                    <div className="field-label">Invite-Code</div>
                    <div className="invite-code" aria-label={`Invite-Code ${activeSquad.inviteCode}`}>
                      {activeSquad.inviteCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCopy}
                    aria-live="polite"
                  >
                    {copied ? 'Kopiert' : 'Code kopieren'}
                  </button>
                </div>
                <p className="hint">
                  Freunde treten mit diesem Code in der App bei. Standort teilen geht nur in der
                  App.
                </p>
              </div>
            )}
          </section>

          <section className="members-section" aria-label="Mitglieder">
            <div className="section-head">
              <span className="eyebrow">MITGLIEDER</span>
              <span className="section-count">{members.length}</span>
            </div>
            {members.length === 0 ? (
              <p className="muted">
                Noch keine Mitglieder sichtbar. Sobald jemand beitritt, erscheint die Person hier.
              </p>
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
                            {member.isSelf ? ' · Du' : ''}
                          </span>
                          <span className="member-sub">
                            {memberSubtitle(member, now)}
                            <span className="sr-only"> · Status: {statusLabel(member.status)}</span>
                          </span>
                        </span>
                        <span className="member-side">
                          <span className="member-distance">
                            {member.isSelf ? 'Du' : formatDistance(member.distanceMeters)}
                          </span>
                          {member.status !== 'paused' && member.location && (
                            <span className="member-battery">
                              {formatBattery(
                                member.location.batteryLevel,
                                member.location.isCharging,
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

      <SquadForms uid={uid} onSelected={onSquadSelected} />
    </>
  );
}

function SquadForms({
  uid,
  onSelected,
}: {
  uid: string;
  onSelected: (squadId: string) => void;
}) {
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
      setError('Gib deinem Squad einen Namen.');
      setInfo(null);
      return;
    }
    setPending('create');
    setError(null);
    setInfo(null);
    try {
      const squad = await createSquad(uid, trimmed);
      setName('');
      setInfo(`Squad „${squad.name}“ erstellt. Teile den Code ${squad.inviteCode}.`);
      onSelected(squad.squadId);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const normalized = filterInviteCodeInput(code);
    if (!isValidInviteCode(normalized)) {
      setError('Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).');
      setInfo(null);
      return;
    }
    setPending('join');
    setError(null);
    setInfo(null);
    try {
      const squad = await joinSquad(uid, normalized);
      setCode('');
      setInfo(`Du bist Squad „${squad.name}“ beigetreten.`);
      onSelected(squad.squadId);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="actions-section" aria-label="Squad erstellen oder beitreten">
      <div className="section-head">
        <span className="eyebrow">SQUAD ERSTELLEN ODER BEITRETEN</span>
      </div>
      {error && <ErrorBanner message={error} />}
      {info && <InfoBanner message={info} />}

      <form className="glass form-card" onSubmit={handleCreate} noValidate>
        <h3 className="card-title">Neuen Squad erstellen</h3>
        <p className="hint">
          Du bekommst einen 6-stelligen Invite-Code. Freunde treten damit in der App bei.
        </p>
        <label className="field">
          <span className="field-label">Squad-Name</span>
          <input
            type="text"
            name="squadName"
            placeholder="z. B. Freitagsrunde"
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
              <Spinner /> Wird erstellt…
            </>
          ) : (
            'Squad erstellen'
          )}
        </button>
      </form>

      <form className="glass form-card" onSubmit={handleJoin} noValidate>
        <h3 className="card-title">Mit Code beitreten</h3>
        <label className="field">
          <span className="field-label">Invite-Code</span>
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
              <Spinner /> Wird beigetreten…
            </>
          ) : (
            'Beitreten'
          )}
        </button>
      </form>
    </section>
  );
}
