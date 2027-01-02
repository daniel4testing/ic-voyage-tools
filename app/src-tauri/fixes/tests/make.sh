#!/bin/sh
# Makes the signed fixes the tests open, with a new key that's thrown away right after. Run it in this folder.
set -e
app=$(cd ../../.. && pwd); tmp=$(mktemp -d)
cd "$app"; npx tauri signer generate --ci -p "" -w "$tmp/key" >/dev/null; cd - >/dev/null
cp "$tmp/key.pub" key.pub
for n in 2 3; do
  word=$([ $n = 2 ] && echo two || echo three)
  mkdir -p "$tmp/$n/assets" "$tmp/$n/ocr"; echo "<p>$word</p>" > "$tmp/$n/index.html"; echo "$word()" > "$tmp/$n/assets/a.js"; echo big > "$tmp/$n/ocr/core.js"
  node "$app/scripts/pack-fix.mjs" $n github "$PWD/$n.fix" "$tmp/$n" 9.9.9-beta.1
  (cd "$app" && npx tauri signer sign -f "$tmp/key" -p "" "$OLDPWD/$n.fix" >/dev/null)
done
rm -r "$tmp"
