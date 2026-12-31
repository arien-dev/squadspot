# SquadSpot release rules. Glance, WorkManager, Hilt, Ktor, OkHttp and
# kotlinx.serialization ship their own consumer rules; these keep model names
# readable in crash reports and keep the serializers used by Supabase DTOs.

-keepattributes Signature, *Annotation*, InnerClasses, EnclosingMethod

-keep class de.ariendev.squadspot.data.model.** { *; }
-keep class de.ariendev.squadspot.data.repository.WidgetSnapshotCodec { *; }

# kotlinx.serialization: keep generated serializers for the Supabase DTOs.
-if @kotlinx.serialization.Serializable class de.ariendev.squadspot.data.remote.**
-keep,allowoptimization,allowshrinking,allowobfuscation class <1>
-keep,allowoptimization,allowshrinking,allowobfuscation class <1>$$serializer { *; }
-keepclassmembers class de.ariendev.squadspot.data.remote.** {
    *** Companion;
}
-keepclasseswithmembers class de.ariendev.squadspot.data.remote.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Services and receivers instantiated by the Android framework.
-keep class de.ariendev.squadspot.service.LocationTrackingService { *; }
-keep class de.ariendev.squadspot.widget.SquadSpotWidgetReceiver { *; }
