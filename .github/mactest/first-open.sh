# What a player sees: a downloaded Barnacle, opened for the first time. Usage: first-open.sh <zip>
W=/tmp/first; mkdir -p $W; cd "$(dirname "$0")"; swiftc ax.swift -o $W/ax & swiftc wins.swift -o $W/wins & wait
# macOS has no timeout command, and "open" can wait for as long as the warning is on screen
limit() { perl -e 'alarm shift; exec @ARGV' "$@"; }
shot() { limit 20 screencapture -x $W/$1.png; sips -Z 1400 -s format jpeg -s formatOptions 70 $W/$1.png --out $W/$1.jpg >/dev/null; echo "B64START $1"; base64 -i $W/$1.jpg | fold -w 4000; echo "B64END"; }
press() { for p in $(pgrep -f "$1"); do limit 20 $W/ax $p press "$2"; done; sleep 3; }
sw_vers; ditto -x -k "$1" /Applications; app=/Applications/Barnacle.app
codesign -dvvv --entitlements - $app 2>&1; codesign -d -r- $app; codesign --verify --deep --strict --verbose=2 $app; limit 30 spctl -a -vv $app
xattr -w com.apple.quarantine "0083;$(printf %x $(date +%s));Safari;$(uuidgen)" $app
limit 30 open $app & sleep 8; $W/wins; shot 1-blocked; press CoreServicesUIAgent Done
# Its window doesn't show when it starts from a link, so it starts on its own first
limit 30 open -a "System Settings"; sleep 15; $W/wins; shot 1b-settings-start
limit 30 open "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Security"
# System Settings can take a minute to show its page on these Macs
for i in $(seq 12); do sleep 5; said=$(limit 20 $W/ax $(pgrep -x "System Settings" | head -1) text | tr '\n' ' '); case "$said" in *"Open Anyway"*) break;; esac; done
echo "SETTINGS after $i tries: ${said: -900}"; shot 2-settings
press "System Settings" "Open Anyway"; $W/wins; shot 3-open-anyway; press CoreServicesUIAgent "Open Anyway"; sleep 3; $W/wins; shot 4-password
pgrep -lf Barnacle.app/Contents || echo "not running"
