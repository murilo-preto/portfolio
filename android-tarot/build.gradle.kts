// One module, at the root: the app is a WebView over the tarot section's static
// export, which build_apk.sh puts in web/site/ (served from assets/site/).
// Java rather than Kotlin, so the build needs no Kotlin plugin.

plugins {
    id("com.android.application") version "8.13.2"
}

// build_apk.sh passes the release key as -P properties; without them the APK
// is signed with the debug key (build_apk.sh --debug-key), installable but not
// updatable by a release build.
val storeFile = providers.gradleProperty("TAROT_STORE_FILE").orNull
val storePassword = providers.gradleProperty("TAROT_STORE_PASSWORD").orNull

android {
    namespace = "dev.mpreto.tarot"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "dev.mpreto.tarot"
        minSdk = 26
        targetSdk = 36
        versionCode = providers.gradleProperty("VERSION_CODE").orNull?.toInt() ?: 1
        versionName = "1.0"
    }

    sourceSets["main"].assets.srcDirs("web")
    androidResources {
        // aapt's default pattern also skips "<dir>_*", which would drop
        // _next/, every script and stylesheet of the export.
        ignoreAssetsPattern = "!.svn:!.git:!.ds_store:!*.scc:!CVS:!thumbs.db:!picasa.ini:!*~"
    }

    signingConfigs {
        create("release") {
            if (storeFile != null) {
                this.storeFile = file(storeFile)
                this.storePassword = storePassword
                keyAlias = "tarot"
                keyPassword = storePassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            // The default rules keep @JavascriptInterface methods.
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName(if (storeFile != null) "release" else "debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.15.0")
    implementation("androidx.core:core:1.17.0")
}
