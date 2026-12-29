#!/usr/bin/env bash
# Puts the built website on the branch site-build of the public repository, in the folder
# public/. That branch has nothing else in it. Touches neither your files nor your branch.
#
#     node site/build.mjs && site/publish.sh
set -euo pipefail
cd "$(dirname "$0")/.."

site="$PWD/target/site"
[ -f "$site/index.html" ] || { echo "Build the site first: node site/build.mjs" >&2; exit 1; }

# A list of files of its own, so that git's real one stays as it is.
index="$(mktemp -d)"
trap 'rm -rf "$index"' EXIT
GIT_INDEX_FILE="$index/files" git --work-tree="$site" add --force --all "$site"
files="$(GIT_INDEX_FILE="$index/files" git write-tree)"
tree="$(printf '040000 tree %s\tpublic\n' "$files" | git mktree)"

from="$(git rev-parse --short HEAD)"
if git fetch --quiet origin site-build 2>/dev/null; then
  old="$(git rev-parse FETCH_HEAD)"
  if [ "$(git rev-parse "$old^{tree}")" = "$tree" ]; then
    echo "The branch site-build already has this version."
    exit 0
  fi
  commit="$(git commit-tree "$tree" -p "$old" -m "Website built from $from")"
else
  commit="$(git commit-tree "$tree" -m "Website built from $from")"
fi
git push origin "$commit:refs/heads/site-build"
