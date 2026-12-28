# SquadSpot release rules. Firebase, Glance, WorkManager and Hilt ship their own
# consumer rules; these keep model names readable in crash reports and keep the
# Firestore timestamp helpers used by the widget snapshot codec.

-keepattributes Signature, *Annotation*
-keep class de.ariendev.squadspot.data.model.** { *; }
-keep class de.ariendev.squadspot.data.repository.WidgetSnapshotCodec { *; }

# Firebase Messaging service is instantiated by the framework.
-keep class de.ariendev.squadspot.service.SquadFcmService { *; }
-keep class de.ariendev.squadspot.service.LocationTrackingService { *; }
-keep class de.ariendev.squadspot.widget.SquadSpotWidgetReceiver { *; }
