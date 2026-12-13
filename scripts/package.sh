#!/bin/sh
# Builds the installable zip (only the files Chrome needs) into dist/.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
out="dist/katy-focus-$version.zip"
mkdir -p dist
rm -f "$out"
zip -q -r "$out" manifest.json LICENSE src popup icons -x "icons/icon.svg"
echo "$out"
