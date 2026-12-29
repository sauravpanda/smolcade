#!/usr/bin/env bash
# Builds the games for the browser, then the iPhone app with them inside.
#
#   apps/ios/build.sh              the games, and the app for the simulator
#   apps/ios/build.sh --web        only the games, before you build in Xcode
#   apps/ios/build.sh --test NAME  the app and its tests, in the simulator with this name or id
#
# The games need what crates/web/build.sh needs. Everything it writes is in target/ios.
set -euo pipefail

cd "$(dirname "$0")/../.."
out=target/ios
mode=${1:-}
case "$mode" in
  "" | --web) ;;
  --test) device=${2:?Name a simulator, as in: apps/ios/build.sh --test "iPhone 16"} ;;
  *) sed -n '2,8p' "$0" >&2; exit 2 ;;
esac

crates/web/build.sh
rm -rf "$out/web"
node crates/web/bundle.mjs "$out/web"

xcode=(xcodebuild -project apps/ios/Smolcade.xcodeproj -scheme Smolcade -derivedDataPath "$out/build" "ARCHS=$(uname -m)")
if [ "$mode" = --test ]; then
  if [[ "$device" =~ ^[0-9A-F-]{36}$ ]]; then where="id=$device"; else where="name=$device"; fi
  "${xcode[@]}" -destination "platform=iOS Simulator,$where" test |
    grep -E "^Test Case .*(passed|failed|skipped)|^([^ ]+:[0-9]+:|xcodebuild:|error:).*|^MEASURED"
  echo "All tests passed."
elif [ -z "$mode" ]; then
  "${xcode[@]}" -destination "generic/platform=iOS Simulator" -quiet build
  echo "$out/build/Build/Products/Debug-iphonesimulator/Smolcade.app"
fi
