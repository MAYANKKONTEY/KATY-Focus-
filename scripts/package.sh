#!/bin/sh
# Builds the installable zip (only the files Chrome needs) into dist/, and copies it
# to katy-focus.zip at the repository root for the README's download link.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
out="dist/katy-focus-$version.zip"
mkdir -p dist
rm -f "$out"
zip -q -r "$out" manifest.json LICENSE src ui popup options welcome icons -x "icons/icon.svg"
cp "$out" katy-focus.zip
echo "$out"
