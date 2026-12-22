#!/bin/sh
# Renders the social image and app icons into public/ with local headless Chrome.
set -e
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
shot() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --allow-file-access-from-files --virtual-time-budget=4000 --window-size="$2" \
  --screenshot="$PWD/../../public/$3" "file://$PWD/$1" 2>/dev/null; }
shot og.html 1200,630 og.png
shot icon.html 512,512 icon-512.png
sips -z 180 180 ../../public/icon-512.png --out ../../public/apple-touch-icon.png >/dev/null
