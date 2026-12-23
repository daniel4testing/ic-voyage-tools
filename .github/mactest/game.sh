set -x
curl -sSfL -o /tmp/g.dmg https://gamemedia.puzzlepirates.com/ec2/yoclient/$([ "$(uname -m)" = arm64 ] && echo yohoho-install.dmg || echo yohoho-install-intel.dmg)
hdiutil attach /tmp/g.dmg -mountpoint /tmp/g -nobrowse -quiet
cp -R "/tmp/g/Puzzle Pirates.app" /Applications/
G="/Applications/Puzzle Pirates.app"
spctl -a -vv "$G"; codesign -dv "$G" 2>&1 | grep -E "Identifier|Authority|Team|flags"; codesign -d --entitlements - "$G" 2>/dev/null | head -40
open "$G"
for i in $(seq 1 24); do sleep 10; ls "$G"/Contents/app/yohoho* 2>/dev/null && break; done; sleep 100
echo "=== log files"; ls -la "$G/Contents/app/" | grep -iE "log|txt"; find ~/Library /Applications -newer /tmp/g.dmg \( -iname "*yohoho*" -o -iname "*java.util.prefs*" -o -ipath "*yoclient*" -o -iname "*puzzlepirates*" \) 2>/dev/null | grep -v "/code/\|/rsrc" | head
echo "=== start of the game's own log"; head -25 "$G"/Contents/app/yohoho*.log | cut -c1-200
ps axo pid,comm | grep -iE "java|puzzle" | grep -v grep
codesign -v "$G" 2>&1 | head -3
cd .github/mactest; sed -e "s/func game() .*/func game() -> [String: Any]? { windows().first { ((\$0[kCGWindowLayer as String] as? Int) ?? 1) == 0 \cd .github/mactest; sed -e 's/contains("java")/contains("puzzle")/' -e 's/^type(.*$//' probe.swift > /tmp/gp.swift; swiftc /tmp/gp.swift -o /tmp/gprobe\cd .github/mactest; sed -e 's/contains("java")/contains("puzzle")/' -e 's/^type(.*$//' probe.swift > /tmp/gp.swift; swiftc /tmp/gp.swift -o /tmp/gprobe [\"java\",\"YoApp\",\"Puzzle Pirates\",\"yohoho\"].contains((\$0[kCGWindowOwnerName as String] as? String) ?? \"\") } }/" -e "s/^type(.*$//" probe.swift > /tmp/gp.swift; swiftc /tmp/gp.swift -o /tmp/gprobe
echo "=== what another app can see of it"; (cd /tmp; perl -e 'alarm 40; exec @ARGV' /tmp/gprobe /tmp/g.txt); cat /tmp/g.txt
mkdir -p /tmp/shots; screencapture -x /tmp/shots/game.png
sips -Z 1100 -s format jpeg -s formatOptions 60 /tmp/shots/game.png --out /tmp/s.jpg >/dev/null
set +x; echo B64START; base64 -b 180 -i /tmp/s.jpg; echo B64END
