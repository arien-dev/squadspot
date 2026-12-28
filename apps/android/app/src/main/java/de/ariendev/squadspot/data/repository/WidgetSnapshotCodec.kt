package de.ariendev.squadspot.data.repository

import de.ariendev.squadspot.data.model.WidgetMember
import de.ariendev.squadspot.data.model.WidgetSquadSnapshot
import org.json.JSONArray
import org.json.JSONObject

/**
 * JSON codec shared in shape with the iOS widget snapshot:
 * generatedAt, squadId, squadName, members[{uid, displayName, initials,
 * distanceMeters, updatedAt, batteryLevel, isCharging, status}].
 */
object WidgetSnapshotCodec {
    fun encode(snapshot: WidgetSquadSnapshot): String {
        val root = JSONObject()
        root.put("generatedAt", snapshot.generatedAt)
        root.put("squadId", snapshot.squadId ?: JSONObject.NULL)
        root.put("squadName", snapshot.squadName)
        val array = JSONArray()
        snapshot.members.forEach { member ->
            array.put(
                JSONObject().apply {
                    put("uid", member.uid)
                    put("displayName", member.displayName)
                    put("initials", member.initials)
                    put("distanceMeters", member.distanceMeters ?: JSONObject.NULL)
                    put("updatedAt", member.updatedAt ?: JSONObject.NULL)
                    put("batteryLevel", member.batteryLevel ?: JSONObject.NULL)
                    put("isCharging", member.isCharging)
                    put("status", member.status)
                },
            )
        }
        root.put("members", array)
        return root.toString()
    }

    fun decode(raw: String?): WidgetSquadSnapshot? {
        if (raw.isNullOrBlank()) return null
        return runCatching {
            val root = JSONObject(raw)
            val membersArray = root.optJSONArray("members") ?: JSONArray()
            val members = buildList {
                for (index in 0 until membersArray.length()) {
                    val item = membersArray.optJSONObject(index) ?: continue
                    add(
                        WidgetMember(
                            uid = item.optString("uid"),
                            displayName = item.optString("displayName"),
                            initials = item.optString("initials").take(2),
                            distanceMeters = if (item.isNull("distanceMeters")) null else item.optDouble("distanceMeters"),
                            updatedAt = if (item.isNull("updatedAt")) null else item.optLong("updatedAt"),
                            batteryLevel = if (item.isNull("batteryLevel")) null else item.optInt("batteryLevel"),
                            isCharging = item.optBoolean("isCharging", false),
                            status = item.optString("status", "stale"),
                        ),
                    )
                }
            }
            WidgetSquadSnapshot(
                generatedAt = root.optLong("generatedAt", System.currentTimeMillis()),
                squadId = if (root.isNull("squadId")) null else root.optString("squadId").takeIf { it.isNotBlank() },
                squadName = root.optString("squadName", "SquadSpot"),
                members = members,
            )
        }.getOrNull()
    }
}
