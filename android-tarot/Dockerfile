# syntax=docker/dockerfile:1
#
# Builds the Tarot Android app without a local JDK or Android SDK. Use
# build_apk.sh rather than this file directly: it first writes the site's
# static export to web/site/, and supplies the version code and the signing
# key (as BuildKit secrets, so the key never enters an image layer).
#
# Stages:
#   android  JDK 17, Android SDK and Gradle, pinned. The SDK part is the Namu
#            app's (mobile/Dockerfile on the Panopto branch), without the NDK:
#            this app has no native code
#   build    gradle assembleRelease
#   apk      the APK alone, for `docker build --output`

# ---------- Android SDK + Gradle ----------
FROM debian:bookworm-slim AS android

# cmdline-tools 22.0. Its successor, 23.0, replaces sdkmanager with a shell
# shim that downloads an unpinned "Android CLI" at build time.
ARG CMDLINE_TOOLS_VERSION=15859902
ARG CMDLINE_TOOLS_SHA1=040d3996a65543d22ec4bf73e4c37aa37a8d4af4
# Gradle itself rather than a wrapper, so the repo carries no wrapper jar.
ARG GRADLE_VERSION=8.14.3
ARG GRADLE_SHA256=bd71102213493060956ec229d946beee57158dbd89d0e62b91bca0fa2c5f3531

RUN apt-get update \
 && apt-get install -y --no-install-recommends openjdk-17-jdk-headless unzip curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:/opt/gradle/bin

RUN curl -fsSL -o /tmp/tools.zip \
      https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS_VERSION}_latest.zip \
 && echo "${CMDLINE_TOOLS_SHA1}  /tmp/tools.zip" | sha1sum -c - \
 && mkdir -p $ANDROID_HOME/cmdline-tools \
 && unzip -q /tmp/tools.zip -d /tmp/tools \
 && mv /tmp/tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm -rf /tmp/tools /tmp/tools.zip

RUN yes | sdkmanager --licenses > /dev/null \
 && sdkmanager --install "platforms;android-36" "build-tools;36.0.0" > /dev/null

RUN curl -fsSL -o /tmp/gradle.zip \
      https://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip \
 && echo "${GRADLE_SHA256}  /tmp/gradle.zip" | sha256sum -c - \
 && unzip -q /tmp/gradle.zip -d /opt \
 && mv /opt/gradle-${GRADLE_VERSION} /opt/gradle \
 && rm /tmp/gradle.zip

# ---------- Build ----------
FROM android AS build
WORKDIR /app

ARG VERSION_CODE=1
ARG APK_NAME=tarot.apk

COPY . .
RUN test -f web/site/tarot/index.html \
 || { echo "web/site/ is missing: build with build_apk.sh, which exports the site first." >&2; exit 1; }

# The signing secrets are optional mounts: without them Gradle signs with the
# debug key, which build_apk.sh allows only under --debug-key. That key is
# made on first use in ~/.android, kept in a cache mount so that one debug
# build installs over the last.
RUN --mount=type=cache,target=/root/.gradle \
    --mount=type=cache,target=/root/.android \
    --mount=type=secret,id=tarot_keystore,required=false \
    --mount=type=secret,id=tarot_keystore_password,required=false \
    SIGNING="" \
 && if [ -f /run/secrets/tarot_keystore ]; then \
      SIGNING="-PTAROT_STORE_FILE=/run/secrets/tarot_keystore \
               -PTAROT_STORE_PASSWORD=$(cat /run/secrets/tarot_keystore_password)"; \
    fi \
 && gradle assembleRelease --no-daemon --console=plain \
      -PVERSION_CODE=${VERSION_CODE} $SIGNING \
 && mkdir -p /out \
 && cp build/outputs/apk/release/*.apk "/out/${APK_NAME}"

# ---------- APK only ----------
FROM scratch AS apk
COPY --from=build /out/ /
