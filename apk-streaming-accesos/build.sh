#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
test -n "$sdk"
platform="$(find "$sdk/platforms" -maxdepth 2 -name android.jar | sort -V | tail -1)"
tools="$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)"
test -f "$platform"; test -x "$tools/aapt2"
mkdir -p build/gen build/classes build/dex build/compiled
"$tools/aapt2" compile --dir res -o build/compiled/resources.zip
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml --java build/gen -o build/resources.apk build/compiled/resources.zip
javac -source 8 -target 8 -cp "$platform" -d build/classes src/MainActivity.java $(find build/gen -name '*.java')
jar cf build/classes.jar -C build/classes .
"$tools/d8" --min-api 23 --lib "$platform" --output build/dex build/classes.jar
cp build/resources.apk build/unsigned.apk
zip -j build/unsigned.apk build/dex/classes.dex
"$tools/zipalign" -f 4 build/unsigned.apk build/aligned.apk
keytool -genkeypair -keystore build/test.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Streaming Nicaragua, O=Test, C=NI" -noprompt
"$tools/apksigner" sign --ks build/test.keystore --ks-pass pass:android --key-pass pass:android --out Streaming-Nicaragua-Enlaces-v1.0.apk build/aligned.apk
"$tools/apksigner" verify --verbose Streaming-Nicaragua-Enlaces-v1.0.apk
ls -lh Streaming-Nicaragua-Enlaces-v1.0.apk
