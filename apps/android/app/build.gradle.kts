plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt.android)
}

android {
    namespace = "de.ariendev.squadspot"
    compileSdk = 35

    defaultConfig {
        applicationId = "de.ariendev.squadspot"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true

        val mapsApiKey = providers.gradleProperty("MAPS_API_KEY")
            .orElse(providers.environmentVariable("MAPS_API_KEY"))
            .orElse("YOUR_ANDROID_MAPS_API_KEY")
            .get()
        manifestPlaceholders["mapsApiKey"] = mapsApiKey

        // Supabase project configuration. Provide SUPABASE_URL and SUPABASE_ANON_KEY
        // via Gradle properties or environment variables (CI uses GitHub variables).
        // Both values are safe to ship in the app: the publishable/anon key is protected by RLS.
        val supabaseUrl = providers.gradleProperty("SUPABASE_URL")
            .orElse(providers.environmentVariable("SUPABASE_URL"))
            .orElse("https://YOUR-PROJECT.supabase.co")
            .get()
        val supabaseAnonKey = providers.gradleProperty("SUPABASE_ANON_KEY")
            .orElse(providers.environmentVariable("SUPABASE_ANON_KEY"))
            .orElse("YOUR_SUPABASE_ANON_KEY")
            .get()
        buildConfigField("String", "SUPABASE_URL", "\"${supabaseUrl.replace("\"", "\\\"")}\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"${supabaseAnonKey.replace("\"", "\\\"")}\"")
    }

    // Optional release signing. The release workflow decodes a keystore from
    // repository secrets into a file and sets SQUADSPOT_KEYSTORE_FILE,
    // SQUADSPOT_KEYSTORE_PASSWORD, SQUADSPOT_KEY_ALIAS and SQUADSPOT_KEY_PASSWORD.
    // Without a keystore the release APK is signed with the debug key so it
    // can still be installed from GitHub Releases for testing.
    val releaseKeystoreFile = providers.environmentVariable("SQUADSPOT_KEYSTORE_FILE").orNull
        ?.takeIf { it.isNotBlank() && rootProject.file(it).exists() }

    signingConfigs {
        if (releaseKeystoreFile != null) {
            create("release") {
                storeFile = rootProject.file(releaseKeystoreFile)
                storePassword = providers.environmentVariable("SQUADSPOT_KEYSTORE_PASSWORD").orNull.orEmpty()
                keyAlias = providers.environmentVariable("SQUADSPOT_KEY_ALIAS").orNull.orEmpty()
                keyPassword = providers.environmentVariable("SQUADSPOT_KEY_PASSWORD").orNull.orEmpty()
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.hilt.navigation.compose)

    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)

    implementation(platform(libs.supabase.bom))
    implementation(libs.supabase.auth)
    implementation(libs.supabase.postgrest)
    implementation(libs.supabase.realtime)
    implementation(libs.ktor.client.okhttp)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.multiplatform.settings)

    implementation(libs.play.services.location)
    implementation(libs.play.services.maps)
    implementation(libs.maps.compose)

    implementation(libs.glance.appwidget)
    implementation(libs.glance.material3)

    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)
    implementation(libs.androidx.work.runtime.ktx)

    debugImplementation(libs.androidx.compose.ui.tooling)

    testImplementation(libs.junit)
}
