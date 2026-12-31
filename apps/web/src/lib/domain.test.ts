import { describe, expect, it } from 'vitest';
import {
  buildMemberSnapshots,
  distanceMeters,
  filterInviteCodeInput,
  formatBattery,
  formatDistance,
  formatRelativeTime,
  generateInviteCode,
  initialsFromDisplayName,
  isSharingActive,
  isValidInviteCode,
  mapLocation,
  mapSquad,
  mapUser,
  normalizeInviteCode,
  resolveMemberStatus,
  type LocationFix,
  type Squad,
  type UserProfile,
} from './domain';

const NOW = 1_800_000_000_000;

function user(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'u1',
    displayName: 'Arien Tschemeris',
    initials: 'AT',
    email: 'arien@example.com',
    fcmTokens: [],
    sharingMode: 'live',
    sharingPrecision: 'precise',
    sharingPausedUntil: null,
    activeSquadIds: ['ABC123'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function location(overrides: Partial<LocationFix> = {}): LocationFix {
  return {
    uid: 'u1',
    lat: 52.52,
    lng: 13.405,
    accuracyMeters: 12,
    speedMps: null,
    heading: null,
    batteryLevel: 80,
    isCharging: false,
    precision: 'precise',
    sharingMode: 'live',
    updatedAt: NOW - 30_000,
    expiresAt: NOW + 24 * 60 * 60 * 1000,
    squadIds: ['ABC123'],
    ...overrides,
  };
}

function squad(overrides: Partial<Squad> = {}): Squad {
  return {
    squadId: 'ABC123',
    name: 'Freitagsrunde',
    inviteCode: 'ABC123',
    ownerUid: 'u1',
    memberUids: ['u1', 'u2'],
    createdAt: 1,
    ...overrides,
  };
}

describe('invite codes', () => {
  it('generates six characters from the alphabet', () => {
    expect(generateInviteCode(() => 0)).toBe('AAAAAA');
    expect(generateInviteCode((max) => max - 1)).toBe('999999');
    const code = generateInviteCode();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
  });

  it('normalizes, filters and validates codes', () => {
    expect(normalizeInviteCode(' abc123 ')).toBe('ABC123');
    expect(filterInviteCodeInput(' ab-12 cd! ')).toBe('AB12CD');
    expect(filterInviteCodeInput('abcdefgh')).toBe('ABCDEF');
    expect(isValidInviteCode('ABC123')).toBe(true);
    expect(isValidInviteCode('abc123')).toBe(false);
    expect(isValidInviteCode('ABC12')).toBe(false);
    expect(isValidInviteCode('ABC12!')).toBe(false);
  });
});

describe('initials', () => {
  it('derives up to two uppercase initials', () => {
    expect(initialsFromDisplayName('Arien Tschemeris')).toBe('AT');
    expect(initialsFromDisplayName('Anna Maria Lea')).toBe('AM');
    expect(initialsFromDisplayName('buffy')).toBe('BU');
    expect(initialsFromDisplayName('   ')).toBe('?');
  });
});

describe('sharing status', () => {
  it('treats live, paused and timed profiles correctly', () => {
    expect(isSharingActive(user({ sharingMode: 'live' }), NOW)).toBe(true);
    expect(isSharingActive(user({ sharingMode: 'paused' }), NOW)).toBe(false);
    expect(
      isSharingActive(user({ sharingMode: 'timed', sharingPausedUntil: NOW + 60_000 }), NOW),
    ).toBe(false);
    expect(
      isSharingActive(user({ sharingMode: 'timed', sharingPausedUntil: NOW - 1 }), NOW),
    ).toBe(true);
    expect(isSharingActive(user({ sharingMode: 'timed', sharingPausedUntil: null }), NOW)).toBe(
      true,
    );
  });

  it('resolves live, stale and paused member status', () => {
    const live = location();
    expect(resolveMemberStatus(user(), live, NOW)).toBe('live');
    expect(resolveMemberStatus(user({ sharingMode: 'paused' }), live, NOW)).toBe('paused');
    expect(resolveMemberStatus(user(), null, NOW)).toBe('stale');
    expect(resolveMemberStatus(user(), location({ updatedAt: NOW - 6 * 60_000 }), NOW)).toBe(
      'stale',
    );
    expect(resolveMemberStatus(user(), location({ expiresAt: NOW - 1 }), NOW)).toBe('stale');
    expect(resolveMemberStatus(user(), location({ sharingMode: 'paused' }), NOW)).toBe('paused');
  });
});

describe('member snapshots', () => {
  it('sorts self first and computes distance from the own location', () => {
    const users = {
      u1: user({ uid: 'u1', displayName: 'Arien', activeSquadIds: ['ABC123'] }),
      u2: user({ uid: 'u2', displayName: 'Buffy', activeSquadIds: ['ABC123'] }),
      u3: user({ uid: 'u3', displayName: 'Ohne Standort', activeSquadIds: ['ABC123'] }),
    };
    const locations = {
      u1: location({ uid: 'u1', lat: 0, lng: 0 }),
      u2: location({ uid: 'u2', lat: 0, lng: 1 }),
    };
    const members = buildMemberSnapshots(squad({ memberUids: ['u3', 'u2', 'u1'] }), users, locations, 'u1', NOW);

    expect(members.map((member) => member.user.uid)).toEqual(['u1', 'u2', 'u3']);
    expect(members[0].isSelf).toBe(true);
    expect(members[0].distanceMeters).toBeNull();
    expect(members[1].status).toBe('live');
    expect(members[1].distanceMeters).toBeCloseTo(111_194.93, 1);
    expect(members[1].position).toEqual({ lat: 0, lng: 1 });
    expect(members[2].status).toBe('stale');
    expect(members[2].distanceMeters).toBeNull();
    expect(members[2].position).toBeNull();
  });

  it('hides positions of paused members and marks expired locations stale', () => {
    const users = {
      u1: user({ uid: 'u1' }),
      u2: user({ uid: 'u2', sharingMode: 'paused' }),
    };
    const locations = {
      u2: location({ uid: 'u2' }),
    };
    const members = buildMemberSnapshots(squad(), users, locations, 'u1', NOW);
    const paused = members.find((member) => member.user.uid === 'u2');
    expect(paused?.status).toBe('paused');
    expect(paused?.position).toBeNull();

    const expired = buildMemberSnapshots(
      squad(),
      { u1: user() },
      { u1: location({ expiresAt: NOW - 1 }) },
      'u1',
      NOW,
    );
    expect(expired[0].status).toBe('stale');
    expect(expired[0].position).toBeNull();
  });

  it('returns an empty list without a squad', () => {
    expect(buildMemberSnapshots(null, {}, {}, 'u1', NOW)).toEqual([]);
  });
});

describe('formatting', () => {
  it('formats relative times', () => {
    expect(formatRelativeTime(null, NOW)).toBe('keine Daten');
    expect(formatRelativeTime(NOW - 30_000, NOW)).toBe('gerade eben');
    expect(formatRelativeTime(NOW - 2 * 60_000, NOW)).toBe('vor 2 Min.');
    expect(formatRelativeTime(NOW - 2 * 60 * 60_000, NOW)).toBe('vor 2 Std.');
    expect(formatRelativeTime(NOW - 2 * 24 * 60 * 60_000, NOW)).toBe('vor 2 T.');
  });

  it('formats distances and battery levels', () => {
    expect(formatDistance(null)).toBe('–');
    expect(formatDistance(500)).toBe('500 m');
    expect(formatDistance(1500)).toBe('1,5 km');
    expect(distanceMeters({ lat: 52, lng: 13 }, { lat: 52, lng: 13 })).toBe(0);
    expect(formatBattery(null, false)).toBe('–');
    expect(formatBattery(80, false)).toBe('80 %');
    expect(formatBattery(80, true)).toBe('80 % · lädt');
  });
});

describe('Firestore mapping', () => {
  it('maps a profile with defaults and timestamps', () => {
    const profile = mapUser('u1', {
      displayName: 'Arien Tschemeris',
      activeSquadIds: ['ABC123'],
      createdAt: { toMillis: () => 1000 },
      sharingMode: 'timed',
      sharingPausedUntil: { toMillis: () => 2000 },
    });
    expect(profile.uid).toBe('u1');
    expect(profile.initials).toBe('AT');
    expect(profile.sharingMode).toBe('timed');
    expect(profile.sharingPausedUntil).toBe(2000);
    expect(profile.createdAt).toBe(1000);
    expect(profile.fcmTokens).toEqual([]);
    expect(profile.sharingPrecision).toBe('precise');
  });

  it('maps squads and locations with safe fallbacks', () => {
    const mappedSquad = mapSquad('ABC123', { name: 'Runde', memberUids: ['u1', 7, 'u2'] });
    expect(mappedSquad.squadId).toBe('ABC123');
    expect(mappedSquad.inviteCode).toBe('ABC123');
    expect(mappedSquad.memberUids).toEqual(['u1', 'u2']);

    const fix = mapLocation('u1', {
      lat: 52.5,
      lng: 13.4,
      batteryLevel: 140,
      updatedAt: { toMillis: () => 500 },
      expiresAt: { toMillis: () => 900 },
      squadIds: ['ABC123'],
    });
    expect(fix.batteryLevel).toBe(100);
    expect(fix.isCharging).toBe(false);
    expect(fix.updatedAt).toBe(500);
    expect(fix.expiresAt).toBe(900);
    expect(fix.speedMps).toBeNull();
    expect(fix.sharingMode).toBe('live');
  });
});
