#!/usr/bin/env bash
# Regenerates every app and Stream Deck plugin icon from apps/desktop/build/icon.svg:
#   apps/desktop/build/icon.png           512px, Linux packages and electron-builder fallback
#   apps/desktop/build/icon.ico           Windows installer and executable
#   apps/desktop/build/icon.icns          macOS bundle
#   apps/desktop/resources/icon.png       Linux window/tray and notification icon at runtime
#   apps/desktop/resources/icon.ico       Windows window and tray icon at runtime
#   apps/streamdeck-plugin/.../imgs/**    Stream Deck plugin marketplace, category, action & key icons
# Needs rsvg-convert (librsvg), magick (ImageMagick), and python3 (or node).
set -euo pipefail

for tool in rsvg-convert magick; do
  command -v "$tool" >/dev/null || { echo "$tool is required" >&2; exit 1; }
done
if ! command -v node >/dev/null && ! command -v python3 >/dev/null; then
  echo "node or python3 is required" >&2
  exit 1
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
desktop="$root/apps/desktop"
plugin_imgs="$root/apps/streamdeck-plugin/com.nick2191.fawtboard.sdPlugin/imgs"
svg="$desktop/build/icon.svg"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# --- Desktop icons ---

for size in 16 24 32 48 64 128 256 512 1024; do
  rsvg-convert -w "$size" -h "$size" "$svg" -o "$tmp/$size.png"
done

cp "$tmp/512.png" "$desktop/build/icon.png"
cp "$tmp/512.png" "$desktop/resources/icon.png"
magick "$tmp"/{16,24,32,48,64,128,256}.png "$desktop/build/icon.ico"
cp "$desktop/build/icon.ico" "$desktop/resources/icon.ico"

# ICNS is a flat container: a header, then one typed, length-prefixed PNG per size.
if command -v node >/dev/null; then
  node - "$tmp" "$desktop/build/icon.icns" <<'EOF'
const fs = require('fs')
const [dir, out] = process.argv.slice(2)
const types = { ic07: 128, ic08: 256, ic09: 512, ic10: 1024 }
const entries = Object.entries(types).map(([type, size]) => {
  const png = fs.readFileSync(`${dir}/${size}.png`)
  const header = Buffer.alloc(8)
  header.write(type, 0, 'ascii')
  header.writeUInt32BE(png.length + 8, 4)
  return Buffer.concat([header, png])
})
const body = Buffer.concat(entries)
const header = Buffer.alloc(8)
header.write('icns', 0, 'ascii')
header.writeUInt32BE(body.length + 8, 4)
fs.writeFileSync(out, Buffer.concat([header, body]))
EOF
else
  python3 - "$tmp" "$desktop/build/icon.icns" <<'EOF'
import struct, sys
src, out = sys.argv[1], sys.argv[2]
chunks = []
for tag, size in [(b'ic07', 128), (b'ic08', 256), (b'ic09', 512), (b'ic10', 1024)]:
    data = open(f'{src}/{size}.png', 'rb').read()
    chunks.append(tag + struct.pack('>I', len(data) + 8) + data)
body = b''.join(chunks)
open(out, 'wb').write(b'icns' + struct.pack('>I', len(body) + 8) + body)
EOF
fi

# --- Stream Deck plugin icons ---

mkdir -p "$plugin_imgs/plugin" "$plugin_imgs/actions/sound" "$plugin_imgs/actions/stop-all"

# Marketplace icon: full-bleed square (Stream Deck masks the corners itself).
sed 's/rx="16"/rx="0"/' "$svg" > "$tmp/sd-marketplace.svg"
rsvg-convert -w 288 -h 288 "$tmp/sd-marketplace.svg" -o "$tmp/sd-marketplace-288.png"
rsvg-convert -w 512 -h 512 "$tmp/sd-marketplace.svg" -o "$tmp/sd-marketplace-512.png"
magick "$tmp/sd-marketplace-288.png" -alpha off "$plugin_imgs/plugin/marketplace.png"
magick "$tmp/sd-marketplace-512.png" -alpha off "$plugin_imgs/plugin/marketplace@2x.png"

# Category icon: monochrome silhouette of the fawtboard puff-cloud with slanted F cutout.
cat > "$tmp/sd-category.svg" <<'EOF'
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <defs>
    <mask id="f-cutout">
      <rect width="64" height="64" fill="white"/>
      <path d="M23.5 22H42.5L39.8 28.5H29.3L28 32.3H37.2L35 38H26.4L24 44.5H17.6L23.5 22Z" fill="black"/>
    </mask>
  </defs>
  <path
    d="M15.5 50C9.7 50 5 45.3 5 39.5C5 34.45 8.55 30.22 13.28 29.2C14.47 19.68 22.58 12.3 32.38 12.3C41.38 12.3 48.95 18.46 51.07 26.8C55.6 28.02 58.9 32.16 58.9 37.08C58.9 44.22 53.12 50 45.98 50H15.5Z"
    fill="#D4D4D8"
    mask="url(#f-cutout)"
  />
  <path d="M49.5 13L55 8.5M56.5 19.5H61.5" stroke="#D4D4D8" stroke-width="3.6" stroke-linecap="round"/>
</svg>
EOF
rsvg-convert -w 28 -h 28 "$tmp/sd-category.svg" -o "$plugin_imgs/plugin/category-icon.png"
rsvg-convert -w 56 -h 56 "$tmp/sd-category.svg" -o "$plugin_imgs/plugin/category-icon@2x.png"

# Play Sound action list icon: monochrome speaker with sound waves.
cat > "$tmp/sd-sound-icon.svg" <<'EOF'
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <path
    d="M10 25C10 23.34 11.34 22 13 22H21.5L35 11.5C36.65 10.22 39 11.4 39 13.48V50.52C39 52.6 36.65 53.78 35 52.5L21.5 42H13C11.34 42 10 40.66 10 39V25Z"
    fill="#D4D4D8"
  />
  <path d="M46.5 23.5C49.8 27.6 49.8 36.4 46.5 40.5" stroke="#D4D4D8" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M53.5 16.5C59.2 24.4 59.2 39.6 53.5 47.5" stroke="#D4D4D8" stroke-width="4.5" stroke-linecap="round"/>
</svg>
EOF
rsvg-convert -w 20 -h 20 "$tmp/sd-sound-icon.svg" -o "$plugin_imgs/actions/sound/icon.png"
rsvg-convert -w 40 -h 40 "$tmp/sd-sound-icon.svg" -o "$plugin_imgs/actions/sound/icon@2x.png"

# Play Sound default key image: neon fawtboard mark shifted slightly up for bottom title text.
cat > "$tmp/sd-sound-key.svg" <<'EOF'
<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" fill="#131026"/>
  <g transform="translate(32 27) scale(0.76) translate(-32 -31)">
    <path
      d="M20.5 49C15.25 49 11 44.75 11 39.5C11 34.95 14.2 31.15 18.45 30.22C19.52 21.65 26.82 15 35.65 15C43.75 15 50.56 20.55 52.47 28.05C56.55 29.15 59.5 32.88 59.5 37.3C59.5 43.76 54.26 49 47.8 49H20.5Z"
      fill="#FF4769"
    />
    <path
      d="M16.5 45C11.25 45 7 40.75 7 35.5C7 30.95 10.2 27.15 14.45 26.22C15.52 17.65 22.82 11 31.65 11C39.75 11 46.56 16.55 48.47 24.05C52.55 25.15 55.5 28.88 55.5 33.3C55.5 39.76 50.26 45 43.8 45H16.5Z"
      fill="#CCFF00"
      stroke="#090714"
      stroke-width="2.6"
      stroke-linejoin="round"
    />
    <path
      d="M25 19H43L40.5 25H30.5L29.3 28.5H38L36 34H27.8L25.5 40H19.5L25 19Z"
      fill="#131026"
    />
    <path
      d="M49 11L54 7M56 17H61"
      stroke="#38F2FF"
      stroke-width="2.8"
      stroke-linecap="round"
    />
  </g>
</svg>
EOF
rsvg-convert -w 72 -h 72 "$tmp/sd-sound-key.svg" -o "$plugin_imgs/actions/sound/key.png"
rsvg-convert -w 144 -h 144 "$tmp/sd-sound-key.svg" -o "$plugin_imgs/actions/sound/key@2x.png"

# Stop All action list icon: monochrome rounded stop square inside ring.
cat > "$tmp/sd-stop-icon.svg" <<'EOF'
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <circle cx="32" cy="32" r="24" stroke="#D4D4D8" stroke-width="5"/>
  <rect x="21" y="21" width="22" height="22" rx="4" fill="#D4D4D8"/>
</svg>
EOF
rsvg-convert -w 20 -h 20 "$tmp/sd-stop-icon.svg" -o "$plugin_imgs/actions/stop-all/icon.png"
rsvg-convert -w 40 -h 40 "$tmp/sd-stop-icon.svg" -o "$plugin_imgs/actions/stop-all/icon@2x.png"

# Stop All default key image: neon coral stop button with neo-pop hard shadow, shifted up for title.
cat > "$tmp/sd-stop-key.svg" <<'EOF'
<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" fill="#131026"/>
  <g transform="translate(0 -4)">
    <rect x="20" y="20" width="28" height="28" rx="7" fill="#38F2FF"/>
    <rect x="16" y="16" width="28" height="28" rx="7" fill="#FF4769" stroke="#090714" stroke-width="2.6"/>
    <rect x="24" y="24" width="12" height="12" rx="2.5" fill="#131026"/>
  </g>
</svg>
EOF
rsvg-convert -w 72 -h 72 "$tmp/sd-stop-key.svg" -o "$plugin_imgs/actions/stop-all/key.png"
rsvg-convert -w 144 -h 144 "$tmp/sd-stop-key.svg" -o "$plugin_imgs/actions/stop-all/key@2x.png"

echo "Wrote desktop icons (build + resources) and Stream Deck plugin icons."
