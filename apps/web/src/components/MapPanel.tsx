import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { avatarPublicUrl } from '../lib/avatars';
import { formatRelativeTime, type MemberSnapshot } from '../lib/domain';
import { usePreferences } from '../lib/preferences';

interface MapPanelProps {
  hasSquad: boolean;
  squadId: string | null;
  squadName: string | null;
  members: MemberSnapshot[];
  memberCount: number;
  liveCount: number;
  selectedUid: string | null;
  onSelectMember: (uid: string) => void;
  ownWebShare: { name: string; updatedAt: number } | null;
}

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const DEFAULT_CENTER: [number, number] = [51.1657, 10.4515];

function buildPinIcon(member: MemberSnapshot, selected: boolean): L.DivIcon {
  const element = document.createElement('div');
  element.className = [
    'squad-pin',
    `status-${member.status}`,
    member.isSelf ? 'is-self' : '',
    selected ? 'is-selected' : '',
    member.isFresh ? 'is-fresh' : '',
    member.location?.source === 'web' ? 'is-web' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const bubble = document.createElement('span');
  bubble.className = 'squad-pin-bubble';
  const initials = document.createElement('span');
  initials.className = 'squad-pin-initials';
  initials.textContent = member.user.initials || '?';
  bubble.appendChild(initials);
  const avatarUrl = avatarPublicUrl(member.user.avatarPath);
  if (avatarUrl) {
    const image = document.createElement('img');
    image.className = 'squad-pin-image';
    image.alt = '';
    image.decoding = 'async';
    // Replace the decorative fallback initials only once the photo loaded.
    image.addEventListener('load', () => initials.remove());
    image.src = avatarUrl;
    bubble.appendChild(image);
  }

  const dot = document.createElement('span');
  dot.className = 'squad-pin-dot';

  element.appendChild(bubble);
  element.appendChild(dot);

  return L.divIcon({
    className: 'squad-pin-wrapper',
    html: element,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });
}

/**
 * Leaflet map with OpenStreetMap tiles (monochrome via CSS filter). Pins show
 * initials and the live/stale status dot; fresh live updates pulse.
 */
export function MapPanel({
  hasSquad,
  squadId,
  squadName,
  members,
  memberCount,
  liveCount,
  selectedUid,
  onSelectMember,
  ownWebShare,
}: MapPanelProps) {
  const { lang, t } = usePreferences();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectMember);
  const fittedSquadRef = useRef<string | null>(null);
  const fittedRef = useRef(false);

  useEffect(() => {
    onSelectRef.current = onSelectMember;
  }, [onSelectMember]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: 6,
      minZoom: 2,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
    });
    L.tileLayer(TILE_URL, {
      subdomains: 'abc',
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    mapRef.current = map;
    // A fresh map instance needs a fresh fit (also after StrictMode remounts).
    fittedSquadRef.current = null;
    fittedRef.current = false;
    const markers = markersRef.current;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markers.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    const positioned = members.filter((member) => member.position !== null);
    const wantedIds = new Set(positioned.map((member) => member.user.uid));
    for (const [memberUid, marker] of markers) {
      if (!wantedIds.has(memberUid)) {
        marker.remove();
        markers.delete(memberUid);
      }
    }
    for (const member of positioned) {
      const position = member.position;
      if (!position) continue;
      const latLng: [number, number] = [position.lat, position.lng];
      const selected = member.user.uid === selectedUid;
      const icon = buildPinIcon(member, selected);
      const existing = markers.get(member.user.uid);
      if (!existing) {
        const marker = L.marker(latLng, {
          icon,
          keyboard: false,
          title: member.user.displayName,
          zIndexOffset: selected ? 1000 : 0,
        });
        marker.on('click', () => onSelectRef.current(member.user.uid));
        marker.addTo(map);
        markers.set(member.user.uid, marker);
      } else {
        existing.setLatLng(latLng);
        existing.setIcon(icon);
        existing.setZIndexOffset(selected ? 1000 : 0);
      }
    }
  }, [members, selectedUid]);

  const fitSignature = members
    .filter((member) => member.position !== null)
    .map((member) => {
      const position = member.position;
      return position ? `${member.user.uid}:${position.lat.toFixed(5)}:${position.lng.toFixed(5)}` : '';
    })
    .join('|');

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (fittedSquadRef.current !== squadId) {
      fittedSquadRef.current = squadId;
      fittedRef.current = false;
    }
    if (fittedRef.current) return;
    const positions: [number, number][] = [];
    for (const member of members) {
      if (member.position) positions.push([member.position.lat, member.position.lng]);
    }
    if (positions.length === 0) return;
    if (positions.length === 1) {
      map.setView(positions[0], 14, { animate: false });
    } else {
      map.fitBounds(L.latLngBounds(positions), {
        paddingTopLeft: [72, 84],
        paddingBottomRight: [72, 104],
        maxZoom: 15,
        animate: false,
      });
    }
    fittedRef.current = true;
    // members is intentionally read from the render that matches fitSignature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squadId, fitSignature]);

  useEffect(() => {
    if (!selectedUid) return;
    const map = mapRef.current;
    if (!map) return;
    const selected = members.find((member) => member.user.uid === selectedUid);
    if (!selected?.position) return;
    map.setView(
      [selected.position.lat, selected.position.lng],
      Math.max(map.getZoom(), 14),
      { animate: true },
    );
    // Only recenter when the selection changes, not on every live update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUid]);

  const noPositions = members.every((member) => member.position === null);

  return (
    <section className="map-pane" aria-label={t('map.aria')}>
      <div ref={containerRef} className="map-canvas" />

      <div className="map-overlay map-overlay-top">
        <div className="glass map-chip">
          <span className="map-chip-title">
            {hasSquad && squadId ? squadName || t('map.squadFallback') : 'SquadSpot'}
          </span>
          <span className="map-chip-meta">
            {hasSquad && squadId
              ? `${
                  memberCount === 1
                    ? t('squad.memberCount', { count: memberCount })
                    : t('squad.memberCountPlural', { count: memberCount })
                } · ${t('squad.liveCount', { count: liveCount })}`
              : t('map.webView')}
          </span>
        </div>
      </div>

      <div className="map-overlay map-overlay-bottom">
        <div className="glass map-note">
          <span className="status-dot status-live" aria-hidden="true" />
          {ownWebShare
            ? `${t('share.browserBy', { name: ownWebShare.name })} · ${formatRelativeTime(
                ownWebShare.updatedAt,
                Date.now(),
                lang,
              )}`
            : t('note.mapApp')}
        </div>
      </div>

      {!hasSquad && (
        <div className="map-empty">
          <div className="glass map-empty-card">
            <div className="eyebrow">{t('map.eyebrow')}</div>
            <h2 className="card-title">{t('map.emptyTitle')}</h2>
            <p className="hint">{t('map.emptyHint')}</p>
          </div>
        </div>
      )}

      {hasSquad && noPositions && (
        <div className="map-empty">
          <div className="glass map-empty-card">
            <div className="eyebrow">{t('map.eyebrow')}</div>
            <h2 className="card-title">{t('map.emptyLocationsTitle')}</h2>
            <p className="hint">{t('map.emptyLocationsHint')}</p>
          </div>
        </div>
      )}
    </section>
  );
}
