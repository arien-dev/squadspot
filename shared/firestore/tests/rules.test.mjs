import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const PROJECT_ID = 'demo-squadspot';
const HOUR_MS = 60 * 60 * 1000;
const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const { FieldValue } = firebase.firestore;

let testEnv;

function future(hours = 24) {
  return new Date(Date.now() + hours * HOUR_MS);
}

function past(hours = 1) {
  return new Date(Date.now() - hours * HOUR_MS);
}

function profile(uid, email, activeSquadIds = [], overrides = {}) {
  return {
    uid,
    displayName: uid.charAt(0).toUpperCase() + uid.slice(1),
    initials: uid.slice(0, 2).toUpperCase(),
    email,
    fcmTokens: [],
    sharingMode: 'live',
    sharingPrecision: 'precise',
    sharingPausedUntil: null,
    activeSquadIds,
    createdAt: past(10),
    updatedAt: past(1),
    ...overrides,
  };
}

function squad(squadId, name, ownerUid, memberUids) {
  return {
    squadId,
    name,
    inviteCode: squadId,
    ownerUid,
    memberUids,
    createdAt: past(10),
  };
}

function location(uid, squadIds, overrides = {}) {
  return {
    uid,
    lat: 52.520008,
    lng: 13.404954,
    accuracyMeters: 8,
    speedMps: 0,
    heading: 0,
    batteryLevel: 80,
    isCharging: false,
    precision: 'precise',
    sharingMode: 'live',
    updatedAt: past(0.2),
    expiresAt: future(24),
    squadIds,
    ...overrides,
  };
}

function client(uid, email = `${uid}@example.com`) {
  return testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();
}

async function seed(documents) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [path, data] of Object.entries(documents)) {
      await db.doc(path).set(data);
    }
  });
}

async function seedBase() {
  await seed({
    'users/alice': profile('alice', 'alice@example.com', ['ABC123']),
    'users/bob': profile('bob', 'bob@example.com', ['ABC123']),
    'users/carol': profile('carol', 'carol@example.com', ['XYZ789']),
    'users/dave': profile('dave', 'dave@example.com', []),
    'users/erin': profile('erin', 'erin@example.com', []),
    'users/zoe': profile('zoe', 'zoe@example.com', []),
    'squads/ABC123': squad('ABC123', 'Berlin Crew', 'alice', ['alice', 'bob']),
    'squads/XYZ789': squad('XYZ789', 'Alpine', 'carol', ['carol']),
    'locations/alice': location('alice', ['ABC123']),
    'locations/bob': location('bob', ['ABC123']),
    'locations/carol': location('carol', ['XYZ789']),
  });
}

function joinBatch(db, squadId, uid, profileData) {
  const batch = db.batch();
  batch.update(db.doc(`squads/${squadId}`), {
    memberUids: [...profileData.memberUids, uid],
  });
  batch.update(db.doc(`users/${uid}`), {
    activeSquadIds: [squadId],
    updatedAt: FieldValue.serverTimestamp(),
  });
  return batch.commit();
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: RULES,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seedBase();
});

after(async () => {
  await testEnv.cleanup();
});

describe('default deny', () => {
  test('unauthenticated clients cannot read squad, user or location', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(db.doc('squads/ABC123').get());
    await assertFails(db.doc('users/alice').get());
    await assertFails(db.doc('locations/alice').get());
  });

  test('unknown collections stay closed', async () => {
    const db = client('alice');
    await assertFails(db.doc('secrets/anything').set({ value: 'x' }));
  });
});

describe('users', () => {
  test('a user can create only their own valid profile without squads', async () => {
    const db = client('frank', 'frank@example.com');
    const created = {
      ...profile('frank', 'frank@example.com', []),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    await assertSucceeds(db.doc('users/frank').set(created));

    const zoeDb = client('zoe');
    await assertFails(
      zoeDb.doc('users/zoe').set({
        ...profile('zoe', 'zoe@example.com', ['ABC123']),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
    await assertFails(
      zoeDb.doc('users/zoe').set({
        ...profile('zoe', 'zoe@example.com', []),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        isAdmin: true,
      }),
    );
    await assertFails(
      zoeDb.doc('users/zoe').set({
        ...profile('zoe', 'other@example.com', []),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  });

  test('profile reads require a shared squad', async () => {
    const bobDb = client('bob');
    await assertSucceeds(bobDb.doc('users/alice').get());
    await assertSucceeds(bobDb.doc('users/bob').get());

    const carolDb = client('carol');
    await assertFails(carolDb.doc('users/alice').get());
    await assertSucceeds(carolDb.doc('users/carol').get());
  });

  test('collection listing is never allowed', async () => {
    const aliceDb = client('alice');
    await assertFails(aliceDb.collection('users').get());
    await assertFails(aliceDb.collection('users').where('activeSquadIds', 'array-contains', 'ABC123').get());
  });

  test('identity fields are immutable', async () => {
    const aliceDb = client('alice');
    await assertFails(
      aliceDb.doc('users/alice').update({
        email: 'new@example.com',
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
    await assertFails(
      aliceDb.doc('users/alice').update({
        uid: 'bob',
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
    await assertFails(
      aliceDb.doc('users/alice').update({
        createdAt: past(99),
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  });

  test('a user cannot forge membership in a squad', async () => {
    const erinDb = client('erin');
    await assertFails(
      erinDb.doc('users/erin').update({
        activeSquadIds: ['XYZ789'],
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
    await assertFails(
      erinDb.doc('users/erin').update({
        activeSquadIds: ['ABC123', 'XYZ789'],
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  });
});

describe('squads', () => {
  test('owners can create a squad whose ID equals the invite code', async () => {
    const erinDb = client('erin');
    const batch = erinDb.batch();
    batch.set(erinDb.doc('squads/NEW123'), {
      ...squad('NEW123', 'Neues Squad', 'erin', ['erin']),
      createdAt: FieldValue.serverTimestamp(),
    });
    batch.update(erinDb.doc('users/erin'), {
      activeSquadIds: ['NEW123'],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertSucceeds(batch.commit());

    // Wrong document ID, mixed-case code or foreign owner must fail.
    await assertFails(
      erinDb.doc('squads/BAD').set({
        ...squad('BAD', 'Bad', 'erin', ['erin']),
        squadId: 'bad-id',
        inviteCode: 'bad-id',
        createdAt: FieldValue.serverTimestamp(),
      }),
    );
    await assertFails(
      erinDb.doc('squads/OTHER1').set({
        ...squad('OTHER1', 'Other', 'alice', ['alice']),
        createdAt: FieldValue.serverTimestamp(),
      }),
    );
  });

  test('squads cannot be listed, but knowing the code opens the squad', async () => {
    const aliceDb = client('alice');
    await assertFails(aliceDb.collection('squads').get());
    await assertFails(aliceDb.collection('squads').where('memberUids', 'array-contains', 'alice').get());
    await assertSucceeds(aliceDb.doc('squads/ABC123').get());

    // The code is the document ID and acts as a bearer invite secret. A
    // non-member who presents it may open exactly that squad, but never list.
    const carolDb = client('carol');
    await assertSucceeds(carolDb.doc('squads/XYZ789').get());
    await assertSucceeds(carolDb.doc('squads/ABC123').get());
    await assertFails(carolDb.collection('squads').get());
  });

  test('a joiner adds only themselves and updates their own membership atomically', async () => {
    const daveDb = client('dave');
    const squadData = squad('ABC123', 'Berlin Crew', 'alice', ['alice', 'bob']);
    await assertSucceeds(joinBatch(daveDb, 'ABC123', 'dave', squadData));

    await assertSucceeds(daveDb.doc('users/alice').get());
    await assertSucceeds(daveDb.doc('locations/alice').get());
  });

  test('a joiner cannot add other users', async () => {
    const zoeDb = client('zoe');
    const batch = zoeDb.batch();
    batch.update(zoeDb.doc('squads/ABC123'), {
      memberUids: ['alice', 'bob', 'zoe', 'erin'],
    });
    batch.update(zoeDb.doc('users/zoe'), {
      activeSquadIds: ['ABC123'],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertFails(batch.commit());
  });

  test('a joiner cannot use a different invite code than the document ID', async () => {
    const zoeDb = client('zoe');
    const batch = zoeDb.batch();
    batch.set(zoeDb.doc('squads/HACK01'), {
      ...squad('HACK01', 'Fake', 'alice', ['alice', 'bob', 'zoe']),
      createdAt: FieldValue.serverTimestamp(),
    });
    batch.update(zoeDb.doc('users/zoe'), {
      activeSquadIds: ['HACK01'],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertFails(batch.commit());
  });

  test('only the owner can rename, only via the name field', async () => {
    const aliceDb = client('alice');
    await assertSucceeds(aliceDb.doc('squads/ABC123').update({ name: 'Berlin' }));
    await assertFails(aliceDb.doc('squads/ABC123').update({ name: '' }));
    await assertFails(aliceDb.doc('squads/ABC123').update({ ownerUid: 'bob' }));

    const bobDb = client('bob');
    await assertSucceeds(bobDb.doc('squads/ABC123').update({ name: 'Crew' }));
    await assertFails(bobDb.doc('squads/ABC123').update({ name: 'X', memberUids: ['bob'] }));
  });

  test('members leave; an owner must transfer ownership or be the last member', async () => {
    const bobDb = client('bob');
    const bobLeave = bobDb.batch();
    bobLeave.update(bobDb.doc('squads/ABC123'), { memberUids: ['alice'] });
    bobLeave.update(bobDb.doc('users/bob'), {
      activeSquadIds: [],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertSucceeds(bobLeave.commit());

    // Bob is no longer a member and cannot read Alice any more.
    await assertFails(bobDb.doc('users/alice').get());
    await assertFails(bobDb.doc('locations/alice').get());

    // Alice is now the sole owner and may delete the squad, not "leave" it.
    const aliceDb = client('alice');
    await assertFails(aliceDb.doc('squads/ABC123').update({ memberUids: [] }));
    await assertFails(bobDb.doc('squads/ABC123').delete());

    const deleteBatch = aliceDb.batch();
    deleteBatch.delete(aliceDb.doc('squads/ABC123'));
    deleteBatch.update(aliceDb.doc('users/alice'), {
      activeSquadIds: [],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertSucceeds(deleteBatch.commit());
  });

  test('an owner with remaining members must hand over ownership while leaving', async () => {
    const aliceDb = client('alice');
    const badBatch = aliceDb.batch();
    badBatch.update(aliceDb.doc('squads/ABC123'), { memberUids: ['bob'] });
    badBatch.update(aliceDb.doc('users/alice'), {
      activeSquadIds: [],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertFails(badBatch.commit());

    const goodBatch = aliceDb.batch();
    goodBatch.update(aliceDb.doc('squads/ABC123'), {
      memberUids: ['bob'],
      ownerUid: 'bob',
    });
    goodBatch.update(aliceDb.doc('users/alice'), {
      activeSquadIds: [],
      updatedAt: FieldValue.serverTimestamp(),
    });
    await assertSucceeds(goodBatch.commit());
  });
});

describe('locations', () => {
  test('members read shared locations; outsiders and self-paused profiles do not', async () => {
    const bobDb = client('bob');
    await assertSucceeds(bobDb.doc('locations/alice').get());

    const carolDb = client('carol');
    await assertFails(carolDb.doc('locations/alice').get());

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('users/alice').update({ sharingMode: 'paused' });
    });
    await assertFails(bobDb.doc('locations/alice').get());
    await assertSucceeds(client('alice').doc('locations/alice').get());
  });

  test('timed sharing is hidden until the pause end and expires with expiresAt', async () => {
    const bobDb = client('bob');
    await seed({
      'users/alice': profile('alice', 'alice@example.com', ['ABC123'], {
        sharingMode: 'timed',
        sharingPausedUntil: future(2),
      }),
      'locations/alice': location('alice', ['ABC123'], { sharingMode: 'timed' }),
    });
    await assertFails(bobDb.doc('locations/alice').get());

    await seed({
      'users/alice': profile('alice', 'alice@example.com', ['ABC123'], {
        sharingMode: 'timed',
        sharingPausedUntil: past(1),
      }),
    });
    await assertSucceeds(bobDb.doc('locations/alice').get());

    await seed({
      'locations/alice': location('alice', ['ABC123'], {
        sharingMode: 'timed',
        expiresAt: past(1),
      }),
    });
    await assertFails(bobDb.doc('locations/alice').get());
    await assertSucceeds(client('alice').doc('locations/alice').get());
  });

  test('a paused location document is hidden even when the profile is live again', async () => {
    await seed({
      'locations/alice': location('alice', ['ABC123'], { sharingMode: 'paused' }),
    });
    await assertFails(client('bob').doc('locations/alice').get());
  });

  test('only the owner writes a valid location matching the profile', async () => {
    const aliceDb = client('alice');
    const valid = {
      ...location('alice', ['ABC123'], {
        lat: 52.52,
        lng: 13.4,
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: future(24),
      }),
    };
    await assertSucceeds(aliceDb.doc('locations/alice').set(valid));

    await assertFails(
      aliceDb.doc('locations/alice').set({ ...valid, batteryLevel: 150 }),
    );
    await assertFails(
      aliceDb.doc('locations/alice').set({ ...valid, lat: 999 }),
    );
    await assertFails(
      aliceDb.doc('locations/alice').set({ ...valid, squadIds: ['ABC123', 'XYZ789'] }),
    );
    await assertFails(
      aliceDb.doc('locations/alice').set({ ...valid, precision: 'coarse' }),
    );
    await assertFails(
      aliceDb.doc('locations/alice').set({
        ...valid,
        updatedAt: past(1),
      }),
    );
    await assertFails(client('bob').doc('locations/alice').set(valid));
    await assertFails(client('alice').doc('locations/bob').set({ ...valid, uid: 'bob' }));
  });

  test('location listing is never allowed', async () => {
    const bobDb = client('bob');
    await assertFails(bobDb.collection('locations').get());
    await assertFails(bobDb.collection('locations').where('squadIds', 'array-contains', 'ABC123').get());
  });
});
