#!/usr/bin/env bash
# Newer PipeWire headers for the Linux desktop build on Ubuntu 22.04.
# Open when the Linux build fails in libspa/pipewire-sys, or when moving the
# Linux build off 22.04.
#
# Why: xcap (screen capture) needs pipewire-rs >= 0.8, whose bindings don't
# compile against 22.04's PipeWire 0.3.48 headers, and the AppImage must be
# built on 22.04 (older glibc; 24.04 also trips CH-196). So the build compiles
# against PipeWire 1.0.5's headers (Ubuntu 24.04's version) and links against
# 22.04's own libpipewire-0.3.so.0: the app needs only symbols 0.3.48 has, so
# it still runs with any PipeWire from 0.3.48 on.
#
# Usage (CI, Linux): scripts/pipewire-headers.sh <prefix>
#   then build with PKG_CONFIG_PATH=<prefix>/pkgconfig.
set -euo pipefail

VERSION=1.0.5
COMMIT=a2287be601710eea0d073261223ec34b92384c8a
PREFIX=${1:?usage: $0 <prefix>}
SOURCE=$(mktemp -d)

git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$VERSION" \
  https://gitlab.freedesktop.org/pipewire/pipewire.git "$SOURCE"
if [ "$(git -C "$SOURCE" rev-parse HEAD)" != "$COMMIT" ]; then
  echo "PipeWire $VERSION is not commit $COMMIT: refusing it" >&2
  exit 1
fi

SPA_INCLUDE=$PREFIX/include/spa-0.2
PW_INCLUDE=$PREFIX/include/pipewire-0.3
mkdir -p "$SPA_INCLUDE" "$PW_INCLUDE/pipewire" "$PREFIX/pkgconfig"
cp -r "$SOURCE/spa/include/spa" "$SPA_INCLUDE/"
(cd "$SOURCE/src/pipewire" &&
  find . -name '*.h' -exec cp --parents {} "$PW_INCLUDE/pipewire/" \;)
IFS=. read -r MAJOR MINOR MICRO <<<"$VERSION"
sed -e "s/@PIPEWIRE_VERSION_MAJOR@/$MAJOR/" \
  -e "s/@PIPEWIRE_VERSION_MINOR@/$MINOR/" \
  -e "s/@PIPEWIRE_VERSION_MICRO@/$MICRO/" \
  -e "s/@PIPEWIRE_API_VERSION@/0.3/" \
  "$SOURCE/src/pipewire/version.h.in" >"$PW_INCLUDE/pipewire/version.h"

cat >"$PREFIX/pkgconfig/libspa-0.2.pc" <<PC
Name: libspa
Description: SPA headers of PipeWire $VERSION
Version: $VERSION
Cflags: -I$SPA_INCLUDE -D_REENTRANT
PC
# Libs: the system's libpipewire-0.3 (libpipewire-0.3-dev installs it).
cat >"$PREFIX/pkgconfig/libpipewire-0.3.pc" <<PC
Name: libpipewire
Description: PipeWire $VERSION headers, the system's library
Version: $VERSION
Requires: libspa-0.2
Libs: -lpipewire-0.3
Cflags: -I$PW_INCLUDE -D_REENTRANT
PC
rm -rf "$SOURCE"
echo "PipeWire $VERSION headers in $PREFIX"
