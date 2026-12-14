#!/bin/bash
# Build the Tarot Android app in Docker. No local Node, JDK or Android SDK.
#
#   ./android-tarot/build_apk.sh              release APK, signed with the release key
#   ./android-tarot/build_apk.sh --debug-key  signed with a throwaway debug key, to try
#                                             it out before creating the release key
#
# Two steps: next-version's `tarot-site` stage exports the tarot section as
# static files into android-tarot/web/site/, then this folder's Dockerfile
# packs them into the APK. The APK lands in android-tarot/dist/ as
# tarot-<versionCode>.apk.
#
# The release key is read from TAROT_KEYSTORE_DIR (default ~/.tarot-keys),
# which create_keystore.sh creates once. Android installs an update only over
# an app signed with the same key, so a --debug-key APK must be uninstalled
# before a release one goes on, and the other way round.

set -euo pipefail

cd "$(dirname "$0")"

DEBUG_KEY=false
for arg in "$@"; do
    case "$arg" in
        --debug-key) DEBUG_KEY=true ;;
        *) echo "Usage: $0 [--debug-key]" >&2; exit 2 ;;
    esac
done

# Android installs an update only over a lower versionCode, so it comes from
# HEAD's commit time in seconds since 2020, which grows across branches and
# merges. It fits versionCode's 2,100,000,000 limit until 2086.
VERSION_CODE=$(( $(git log -1 --format=%ct HEAD) - 1577836800 ))

SECRETS=()
SUFFIX=""
if [ "$DEBUG_KEY" = true ]; then
    SUFFIX="-debugkey"
else
    KEY_DIR="${TAROT_KEYSTORE_DIR:-$HOME/.tarot-keys}"
    if [ ! -f "$KEY_DIR/release.keystore" ] || [ ! -f "$KEY_DIR/password" ]; then
        echo "No release key in $KEY_DIR. Create it once with android-tarot/create_keystore.sh," >&2
        echo "or try the app first with --debug-key." >&2
        exit 1
    fi
    SECRETS=(
        --secret "id=tarot_keystore,src=$KEY_DIR/release.keystore"
        --secret "id=tarot_keystore_password,src=$KEY_DIR/password"
    )
fi
APK_NAME="tarot-$VERSION_CODE$SUFFIX.apk"

export DOCKER_BUILDKIT=1

echo "Exporting the tarot section..."
rm -rf web
docker build --target tarot-site --output type=local,dest=web/site ../next-version

echo "Building $APK_NAME..."
docker build \
    --target apk \
    --build-arg "VERSION_CODE=$VERSION_CODE" \
    --build-arg "APK_NAME=$APK_NAME" \
    "${SECRETS[@]}" \
    --output type=local,dest=dist \
    .

echo "Built android-tarot/dist/$APK_NAME ($(du -h "dist/$APK_NAME" | cut -f1))"
