package de.ariendev.squadspot.di

import android.content.Context
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationServices
import com.russhwolf.settings.SharedPreferencesSettings
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import de.ariendev.squadspot.BuildConfig
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.auth.SettingsSessionManager
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.realtime.Realtime
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    @Provides
    @Singleton
    fun provideSupabaseClient(@ApplicationContext context: Context): SupabaseClient {
        val sessionPreferences = context.getSharedPreferences(
            "squadspot_supabase_session",
            Context.MODE_PRIVATE,
        )
        return createSupabaseClient(
            supabaseUrl = BuildConfig.SUPABASE_URL.trim().trimEnd('/'),
            supabaseKey = BuildConfig.SUPABASE_ANON_KEY.trim(),
        ) {
            install(Auth) {
                // Redirect target for OAuth ("Continue with Google"):
                // squadspot://login-callback. Handled in MainActivity via
                // supabase.handleDeeplink(intent).
                scheme = "squadspot"
                host = "login-callback"
                sessionManager = SettingsSessionManager(
                    SharedPreferencesSettings(sessionPreferences),
                )
            }
            install(Postgrest)
            install(Realtime)
        }
    }

    @Provides
    @Singleton
    fun provideFusedLocationClient(@ApplicationContext context: Context): FusedLocationProviderClient =
        LocationServices.getFusedLocationProviderClient(context)
}
