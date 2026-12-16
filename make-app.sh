#!/bin/bash
# Builds "Lyric Scenes.app" in /Applications from the Electron copy already installed in this folder.
# Run once:  cd ~/Documents/lyric-scenes && bash make-app.sh   (run it again after any update to refresh the app)
set -e
cd "$(dirname "$0")"
APP="/Applications/Lyric Scenes.app"
SRC="node_modules/electron/dist/Electron.app"
[ -d "$SRC" ] || { echo "Can't find $SRC. Run 'npm install' (and the Electron fix) first."; exit 1; }

echo "Closing any running copy..."
osascript -e 'tell application "Lyric Scenes" to quit' >/dev/null 2>&1 || true
sleep 1

echo "Building $APP ..."
rm -rf "$APP"
ditto "$SRC" "$APP"
mkdir -p "$APP/Contents/Resources/app"
cp -R main.js preload.js package.json renderer "$APP/Contents/Resources/app/"

PL="$APP/Contents/Info.plist"
PB=/usr/libexec/PlistBuddy
$PB -c "Set :CFBundleName Lyric Scenes" "$PL"
$PB -c "Set :CFBundleDisplayName Lyric Scenes" "$PL" 2>/dev/null || $PB -c "Add :CFBundleDisplayName string Lyric Scenes" "$PL"
$PB -c "Set :CFBundleIdentifier com.yengpin.lyricscenes" "$PL"
$PB -c "Set :CFBundleShortVersionString 0.1.0" "$PL" 2>/dev/null || true

if [ -f icon.png ]; then
  echo "Making the icon..."
  IS="$(mktemp -d)/icon.iconset"; mkdir -p "$IS"
  for s in 16 32 128 256 512; do
    sips -z $s $s icon.png --out "$IS/icon_${s}x${s}.png" >/dev/null
    sips -z $((s*2)) $((s*2)) icon.png --out "$IS/icon_${s}x${s}@2x.png" >/dev/null
  done
  iconutil -c icns "$IS" -o "$APP/Contents/Resources/electron.icns"
fi

echo "Signing (local, so macOS lets it open)..."
xattr -cr "$APP"
codesign --force --deep --sign - "$APP"

echo ""
echo "Done. Open it from Launchpad or Applications, or run:  open -a 'Lyric Scenes'"
