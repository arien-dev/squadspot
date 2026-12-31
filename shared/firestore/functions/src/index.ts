import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { logger } from "firebase-functions";
import { onDocumentDeleted, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";

import {
  chunk,
  displayNameOf,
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
  STALE_AFTER_MINUTES,
} from "./logic";
import type { LocationData, NotificationContent, ProfileData, SquadData } from "./logic";

initializeApp();
const db = getFirestore();
const messaging = getMessaging();

/**
 * All functions are deployed to this region. Change it here or set
 * FUNCTIONS_REGION at deploy time. The Firestore location is independent.
 */
const REGION = process.env.FUNCTIONS_REGION || "europe-west1";

/** Must match the notification channel created by the Android app. */
const UPDATES_CHANNEL_ID = "squadspot_updates";
const ANDROID_NOTIFICATION_ICON = "ic_stat_location";

const USERS = "users";
const SQUADS = "squads";
const LOCATIONS = "locations";
/**
 * Server-only bookkeeping for stale alerts. The catch-all rule in
 * firestore.rules denies every client read and write on this collection.
 */
const ALERT_STATE = "alertState";

async function loadProfiles(uids: string[]): Promise<Map<string, ProfileData>> {
  const unique = [...new Set(uids)];
  const profiles = new Map<string, ProfileData>();
  if (unique.length === 0) return profiles;
  const snapshots = await db.getAll(...unique.map((uid) => db.collection(USERS).doc(uid)));
  snapshots.forEach((snapshot, index) => {
    if (snapshot.exists) {
      profiles.set(unique[index], snapshot.data() as ProfileData);
    }
  });
  return profiles;
}

async function loadLocations(uids: string[]): Promise<Map<string, LocationData>> {
  const unique = [...new Set(uids)];
  const locations = new Map<string, LocationData>();
  if (unique.length === 0) return locations;
  const snapshots = await db.getAll(...unique.map((uid) => db.collection(LOCATIONS).doc(uid)));
  snapshots.forEach((snapshot, index) => {
    if (snapshot.exists) {
      locations.set(unique[index], snapshot.data() as LocationData);
    }
  });
  return locations;
}

/**
 * Sends one notification + data message to every FCM token of the given
 * users. Tokens that FCM reports as permanently invalid are removed from the
 * owning user document. Payloads never contain coordinates.
 */
async function sendToUsers(
  recipientUids: string[],
  content: NotificationContent,
  preloadedProfiles?: Map<string, ProfileData>,
): Promise<number> {
  const recipients = [...new Set(recipientUids)];
  const profiles = preloadedProfiles ?? (await loadProfiles(recipients));

  const tokenOwners = new Map<string, string>();
  for (const uid of recipients) {
    for (const token of fcmTokensOf(profiles.get(uid))) {
      if (!tokenOwners.has(token)) tokenOwners.set(token, uid);
    }
  }

  const tokens = [...tokenOwners.keys()];
  if (tokens.length === 0) return 0;

  let successCount = 0;
  const invalidTokens = new Set<string>();

  for (const group of chunk(tokens)) {
    const response = await messaging.sendEachForMulticast({
      tokens: group,
      notification: { title: content.title, body: content.body },
      data: content.data,
      android: {
        priority: "high",
        notification: {
          channelId: UPDATES_CHANNEL_ID,
          icon: ANDROID_NOTIFICATION_ICON,
          sound: "default",
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
          },
        },
      },
    });

    successCount += response.successCount;
    response.responses.forEach((result, index) => {
      if (!result.success) {
        const code = result.error?.code;
        if (code && INVALID_TOKEN_CODES.has(code)) {
          invalidTokens.add(group[index]);
        }
      }
    });

    if (response.failureCount > 0) {
      logger.warn("FCM delivery had failures", {
        type: content.data.type,
        success: response.successCount,
        failure: response.failureCount,
      });
    }
  }

  if (invalidTokens.size > 0) {
    await removeInvalidTokens(invalidTokens, tokenOwners);
  }
  return successCount;
}

async function removeInvalidTokens(
  tokens: Set<string>,
  tokenOwners: Map<string, string>,
): Promise<void> {
  const tokensByUser = new Map<string, string[]>();
  for (const token of tokens) {
    const uid = tokenOwners.get(token);
    if (!uid) continue;
    const list = tokensByUser.get(uid) ?? [];
    list.push(token);
    tokensByUser.set(uid, list);
  }
  if (tokensByUser.size === 0) return;

  const batch = db.batch();
  for (const [uid, userTokens] of tokensByUser) {
    batch.update(db.collection(USERS).doc(uid), {
      fcmTokens: FieldValue.arrayRemove(...userTokens),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
}

/**
 * Notifies existing squad members when somebody joins.
 * Data contract: type = "squad_member_joined".
 */
export const notifySquadMemberJoined = onDocumentUpdated(
  { document: "squads/{squadId}", region: REGION },
  async (event) => {
    const before = event.data?.before.data() as SquadData | undefined;
    const after = event.data?.after.data() as SquadData | undefined;
    if (!after) return;

    const beforeUids = memberUidsOf(before);
    const members = memberUidsOf(after);

    // Members who left no longer need their stale-alert bookkeeping.
    const removed = beforeUids.filter((uid) => !members.includes(uid));
    if (removed.length > 0) {
      const batch = db.batch();
      for (const uid of removed) {
        batch.delete(db.collection(ALERT_STATE).doc(`${event.params.squadId}_${uid}`));
      }
      await batch.commit();
    }

    const joined = newMemberUids(beforeUids, members);
    if (joined.length === 0) return;

    const recipients = members.filter((uid) => !joined.includes(uid));
    if (recipients.length === 0) return;

    const profiles = await loadProfiles([...recipients, ...joined]);
    const joinerNames = joined.map((uid) => displayNameOf(profiles.get(uid)));
    const content = memberJoinedNotification(
      event.params.squadId,
      squadNameOf(after),
      joinerNames,
    );
    const sent = await sendToUsers(recipients, content, profiles);
    logger.info("Member joined notification processed", {
      joined: joined.length,
      recipients: recipients.length,
      sent,
    });
  },
);

/**
 * Removes server-side stale-alert state when the last member deletes a squad.
 */
export const cleanupSquadAlertState = onDocumentDeleted(
  { document: "squads/{squadId}", region: REGION },
  async (event) => {
    const squadId = event.params.squadId;
    const snapshot = await db.collection(ALERT_STATE).where("squadId", "==", squadId).get();
    if (snapshot.empty) return;
    const docs = snapshot.docs;
    for (let index = 0; index < docs.length; index += 450) {
      const batch = db.batch();
      for (const doc of docs.slice(index, index + 450)) {
        batch.delete(doc.ref);
      }
      await batch.commit();
    }
    logger.info("Squad alert state cleaned", { removed: docs.length });
  },
);

/**
 * Checks every 15 minutes whether an actively sharing member has a location
 * document that was not updated for STALE_AFTER_MINUTES and alerts the other
 * squad members once per stale episode.
 * Data contract: type = "squad_location_stale".
 */
export const notifyStaleLocations = onSchedule(
  { schedule: "every 15 minutes", region: REGION, timeZone: "Europe/Berlin" },
  async () => {
    const nowMs = Date.now();
    const squadsSnapshot = await db.collection(SQUADS).get();
    let notified = 0;

    for (const squadSnapshot of squadsSnapshot.docs) {
      const squadId = squadSnapshot.id;
      const members = memberUidsOf(squadSnapshot.data() as SquadData);
      if (members.length < 2) continue;

      const alertRefs = members.map((uid) =>
        db.collection(ALERT_STATE).doc(`${squadId}_${uid}`),
      );
      const [profiles, locations, alertSnapshots] = await Promise.all([
        loadProfiles(members),
        loadLocations(members),
        db.getAll(...alertRefs),
      ]);

      for (let index = 0; index < members.length; index += 1) {
        const uid = members[index];
        const alertRef = alertRefs[index];
        const alertSnapshot = alertSnapshots[index];
        const profile = profiles.get(uid);
        const location = locations.get(uid);

        const minutes = isSharingActiveAt(profile, nowMs)
          ? staleLocationMinutes(location, nowMs, STALE_AFTER_MINUTES)
          : null;
        const updatedAtMs = locationUpdatedAtMs(location);

        if (minutes === null || updatedAtMs === null) {
          if (alertSnapshot.exists) await alertRef.delete();
          continue;
        }

        if (alertSnapshot.exists) {
          const previous = alertSnapshot.data() as { locationUpdatedAt?: unknown };
          if (previous.locationUpdatedAt === updatedAtMs) continue;
        }

        const recipients = members.filter((memberUid) => memberUid !== uid);
        const content = staleLocationNotification(
          squadId,
          uid,
          displayNameOf(profile),
          minutes,
        );
        const sent = await sendToUsers(recipients, content, profiles);
        await alertRef.set({
          squadId,
          memberUid: uid,
          locationUpdatedAt: updatedAtMs,
          notifiedAt: FieldValue.serverTimestamp(),
        });
        notified += 1;
        logger.info("Stale location alert processed", {
          recipients: recipients.length,
          sent,
        });
      }
    }

    logger.info("Stale location check finished", {
      squads: squadsSnapshot.size,
      notified,
    });
  },
);

/**
 * Callable for squad members: sends a "squad_invite" push to the user with
 * the given e-mail address, if that account exists. The response is always
 * { ok: true } so the callable cannot be used to enumerate accounts.
 */
export const sendSquadInvite = onCall({ region: REGION }, async (request) => {
  const callerUid = request.auth?.uid;
  if (!callerUid) {
    throw new HttpsError("unauthenticated", "Anmeldung erforderlich.");
  }

  const squadId =
    typeof request.data?.squadId === "string" ? request.data.squadId.trim().toUpperCase() : "";
  const email =
    typeof request.data?.email === "string" ? request.data.email.trim().toLowerCase() : "";
  if (!/^[A-Z0-9]{6}$/.test(squadId)) {
    throw new HttpsError("invalid-argument", "Ungültiger Invite-Code.");
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError("invalid-argument", "Ungültige E-Mail-Adresse.");
  }

  const squadSnapshot = await db.collection(SQUADS).doc(squadId).get();
  const squad = squadSnapshot.exists ? (squadSnapshot.data() as SquadData) : undefined;
  if (!squad || !memberUidsOf(squad).includes(callerUid)) {
    throw new HttpsError("permission-denied", "Du bist kein Mitglied dieses Squads.");
  }

  const matches = await db.collection(USERS).where("email", "==", email).limit(1).get();
  if (matches.empty) return { ok: true };
  const targetUid = matches.docs[0].id;
  if (targetUid === callerUid) return { ok: true };

  const inviterSnapshot = await db.collection(USERS).doc(callerUid).get();
  const inviterName = displayNameOf(
    inviterSnapshot.exists ? (inviterSnapshot.data() as ProfileData) : undefined,
  );
  const content = squadInviteNotification(
    squadId,
    squadId,
    squadNameOf(squad),
    inviterName,
  );
  const sent = await sendToUsers([targetUid], content);
  logger.info("Squad invite processed", { sent });
  return { ok: true };
});
