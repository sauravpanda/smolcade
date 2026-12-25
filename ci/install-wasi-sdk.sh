#!/usr/bin/env bash
# Installs WASI SDK 34 for x86-64 Linux into the given folder. The archive is
# unpacked only if its SHA-256 matches the one GitHub lists for the release:
# https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-34
set -euo pipefail

folder="${1:?Usage: install-wasi-sdk.sh <folder>}"
url=https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-34/wasi-sdk-34.0-x86_64-linux.tar.gz
sha256=b761e3a0721dbae9c09a0059e5fdb2bf917d1b4a8a7b430fb3b5aafb0984b2c4

archive="$(mktemp)"
trap 'rm -f "$archive"' EXIT
curl --fail --silent --show-error --location --retry 3 --output "$archive" "$url"
echo "$sha256  $archive" | sha256sum --check --status || {
  echo "The WASI SDK archive does not have the expected SHA-256." >&2
  exit 1
}
mkdir -p "$folder"
tar -xzf "$archive" -C "$folder" --strip-components=1
