package de.ariendev.squadspot.data.repository

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "squadspot_prefs")

@Singleton
class LocalPreferences @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val dataStore: DataStore<Preferences> = context.dataStore

    private object Keys {
        val SELECTED_SQUAD_ID = stringPreferencesKey("selected_squad_id")
        val ONBOARDING_COMPLETED = booleanPreferencesKey("onboarding_completed")
        val FCM_TOKEN = stringPreferencesKey("fcm_token")
        val WIDGET_SNAPSHOT = stringPreferencesKey("widget_snapshot_json")
    }

    val selectedSquadId: Flow<String?> = dataStore.data
        .map { it[Keys.SELECTED_SQUAD_ID] }
        .distinctUntilChanged()

    val onboardingCompleted: Flow<Boolean> = dataStore.data
        .map { it[Keys.ONBOARDING_COMPLETED] ?: false }
        .distinctUntilChanged()

    val fcmToken: Flow<String?> = dataStore.data
        .map { it[Keys.FCM_TOKEN] }
        .distinctUntilChanged()

    val widgetSnapshot: Flow<String?> = dataStore.data
        .map { it[Keys.WIDGET_SNAPSHOT] }
        .distinctUntilChanged()

    suspend fun selectedSquadIdOnce(): String? = dataStore.data.first()[Keys.SELECTED_SQUAD_ID]

    suspend fun fcmTokenOnce(): String? = dataStore.data.first()[Keys.FCM_TOKEN]

    suspend fun widgetSnapshotOnce(): String? = dataStore.data.first()[Keys.WIDGET_SNAPSHOT]

    suspend fun setSelectedSquadId(squadId: String?) {
        dataStore.edit { prefs ->
            if (squadId == null) prefs.remove(Keys.SELECTED_SQUAD_ID) else prefs[Keys.SELECTED_SQUAD_ID] = squadId
        }
    }

    suspend fun setOnboardingCompleted(completed: Boolean) {
        dataStore.edit { it[Keys.ONBOARDING_COMPLETED] = completed }
    }

    suspend fun setFcmToken(token: String?) {
        dataStore.edit { prefs ->
            if (token == null) prefs.remove(Keys.FCM_TOKEN) else prefs[Keys.FCM_TOKEN] = token
        }
    }

    suspend fun setWidgetSnapshot(json: String) {
        dataStore.edit { it[Keys.WIDGET_SNAPSHOT] = json }
    }

    suspend fun clearUserData() {
        dataStore.edit { prefs ->
            prefs.remove(Keys.SELECTED_SQUAD_ID)
            prefs.remove(Keys.FCM_TOKEN)
            prefs.remove(Keys.WIDGET_SNAPSHOT)
        }
    }
}
