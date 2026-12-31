import assert from "node:assert/strict";
import test from "node:test";
import {
  chunk,
  fcmTokensOf,
  INVALID_TOKEN_CODES,
  isSharingActiveAt,
  locationUpdatedAtMs,
  memberJoinedNotification,
  memberUidsOf,
  newMemberUids,
  squadInviteNotification,
  squadNameOf,
  staleLocationMinutes,
  staleLocationNotification,
} from "./logic";

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

test("newMemberUids returns only newly added members", () => {
  assert.deepEqual(newMemberUids(["a", "b"], ["a", "b", "c", "d"]), ["c", "d"]);
  assert.deepEqual(newMemberUids(["a"], ["a"]), []);
  assert.deepEqual(newMemberUids([], ["a"]), ["a"]);
});

test("memberUidsOf ignores malformed entries", () => {
  assert.deepEqual(memberUidsOf(undefined), []);
  assert.deepEqual(memberUidsOf({ memberUids: "nope" }), []);
  assert.deepEqual(memberUidsOf({ memberUids: ["a", "", 42, "b"] }), ["a", "b"]);
});

test("fcmTokensOf limits itself to strings", () => {
  assert.deepEqual(fcmTokensOf(null), []);
  assert.deepEqual(fcmTokensOf({ fcmTokens: ["t1", 7, null, "t2", ""] }), ["t1", "t2"]);
});

test("isSharingActiveAt follows live, paused and timed semantics", () => {
  assert.equal(isSharingActiveAt(undefined, NOW), false);
  assert.equal(isSharingActiveAt({ sharingMode: "live" }, NOW), true);
  assert.equal(isSharingActiveAt({ sharingMode: "paused" }, NOW), false);
  assert.equal(
    isSharingActiveAt(
      { sharingMode: "timed", sharingPausedUntil: { toMillis: () => NOW + 5 * MINUTE } },
      NOW,
    ),
    false,
  );
  assert.equal(
    isSharingActiveAt(
      { sharingMode: "timed", sharingPausedUntil: { toMillis: () => NOW - 1 } },
      NOW,
    ),
    true,
  );
  assert.equal(isSharingActiveAt({ sharingMode: "timed" }, NOW), true);
});

test("staleLocationMinutes only reports old, active, unexpired locations", () => {
  const fresh = { updatedAt: { toMillis: () => NOW - 4 * MINUTE } };
  const stale = { updatedAt: { toMillis: () => NOW - 25 * MINUTE } };
  const expired = {
    updatedAt: { toMillis: () => NOW - 60 * MINUTE },
    expiresAt: { toMillis: () => NOW - 1 },
  };
  const paused = { updatedAt: { toMillis: () => NOW - 60 * MINUTE }, sharingMode: "paused" };

  assert.equal(staleLocationMinutes(undefined, NOW), null);
  assert.equal(staleLocationMinutes(fresh, NOW), null);
  assert.equal(staleLocationMinutes(stale, NOW), 25);
  assert.equal(staleLocationMinutes(expired, NOW), null);
  assert.equal(staleLocationMinutes(paused, NOW), null);
  assert.equal(staleLocationMinutes({ updatedAt: { toMillis: () => NOW - 15 * MINUTE } }, NOW, 20), null);
  assert.equal(locationUpdatedAtMs(stale), NOW - 25 * MINUTE);
  assert.equal(locationUpdatedAtMs({}), null);
});

test("notifications contain data only strings and no coordinates", () => {
  const joined = memberJoinedNotification("ABC123", "Berlin Crew", ["Alice"]);
  assert.equal(joined.title, "Neues Mitglied");
  assert.equal(joined.body, "Alice ist „Berlin Crew“ beigetreten.");
  assert.deepEqual(joined.data, {
    type: "squad_member_joined",
    squadId: "ABC123",
    title: joined.title,
    body: joined.body,
  });

  const joinedPlural = memberJoinedNotification("ABC123", "Berlin Crew", ["Alice", "Bob"]);
  assert.equal(joinedPlural.title, "Neue Mitglieder");
  assert.equal(joinedPlural.body, "Alice, Bob sind „Berlin Crew“ beigetreten.");

  const stale = staleLocationNotification("ABC123", "uid-1", "Carol", 12);
  assert.equal(stale.data.type, "squad_location_stale");
  assert.equal(stale.data.squadId, "ABC123");
  assert.equal(stale.data.memberUid, "uid-1");
  assert.match(stale.body, /Carol/);
  assert.match(stale.body, /12 Min\./);

  const invite = squadInviteNotification("ABC123", "ABC123", "Berlin Crew", "Dave");
  assert.equal(invite.data.type, "squad_invite");
  assert.equal(invite.data.inviteCode, "ABC123");
  assert.equal(invite.body, "Dave hat dich in den Squad „Berlin Crew“ eingeladen.");

  for (const content of [joined, joinedPlural, stale, invite]) {
    for (const value of Object.values(content.data)) {
      assert.equal(typeof value, "string");
    }
    assert.equal("lat" in content.data, false);
    assert.equal("lng" in content.data, false);
  }
});

test("chunk splits token lists at the FCM limit", () => {
  const tokens = Array.from({ length: 1201 }, (_, index) => `t${index}`);
  const groups = chunk(tokens);
  assert.deepEqual(
    groups.map((group) => group.length),
    [500, 500, 201],
  );
  assert.deepEqual(chunk([], 500), []);
  assert.deepEqual(chunk(["a", "b", "c"], 2), [["a", "b"], ["c"]]);
});

test("squadNameOf trims and falls back", () => {
  assert.equal(squadNameOf({ name: "  Berlin Crew  " }), "Berlin Crew");
  assert.equal(squadNameOf({ name: "" }), "Squad");
  assert.equal(squadNameOf(undefined), "Squad");
});

test("invalid token codes cover unregistered and malformed tokens", () => {
  assert.equal(INVALID_TOKEN_CODES.has("messaging/registration-token-not-registered"), true);
  assert.equal(INVALID_TOKEN_CODES.has("messaging/internal-error"), false);
});
