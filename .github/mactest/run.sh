# Opens Barnacle beside a stand-in for the game and uses it a little. Usage: run.sh <Barnacle.app>
app="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")"; W=/tmp/mactest; mkdir -p $W
swiftc ax.swift -o $W/ax & swiftc wins.swift -o $W/wins & javac -d $W StandIn.java & wait
shot() { screencapture -x $W/$1.png; sips -Z 1100 -s format jpeg -s formatOptions 60 $W/$1.png --out $W/$1.jpg >/dev/null; echo "B64START $1"; base64 -i $W/$1.jpg | fold -w 4000; echo "B64END"; }
# The stand-in runs from where the real game does
game="/Applications/Puzzle Pirates.app/Contents"; mkdir -p "$game/runtime/Contents" "$game/app"
cp -R "$(/usr/libexec/java_home)" "$game/runtime/Contents/Home"
echo "2026/12/23 18:42:44:789 INFO hn.doLog: Starting." > "$game/app/yohoho_$(($(date +%s) * 1000)).log"; sleep 1
"$game/runtime/Contents/Home/bin/java" -cp $W StandIn > /dev/null 2>&1 &
chat=~/Documents/Tester_emerald_chat; mkdir -p ~/Documents; echo "[$(date +%T)] Ahoy" > $chat; sleep 6
open "$app"; sleep 10
pid=$(pgrep -f "$app/Contents/MacOS" | head -1); echo "Barnacle runs as $pid"; [ -n "$pid" ] || exit 1
# The window can take a moment to answer: up to 6 tries
ax() { for i in 1 2 3 4 5 6; do r=$($W/ax $pid "$@"); case "$r" in *"NOT FOUND"*) sleep 2;; *) break;; esac; done; echo "$r" | cut -c1-600; sleep 2; }
shot 1-terms
ax press "I agree"; ax press "Let's start"; sleep 4; echo "SAYS: $($W/ax $pid text)"; shot 2-chatlog
ax press "Next"; echo "SAYS: $($W/ax $pid text)"; ax press "Next"; ax press "Next"; ax press "Left of the game"; sleep 2
echo "WINDOWS, docked:"; $W/wins; shot 3-docked
ax press "Next"; ax press "Finish"
echo "[$(date +%T)] Topid has come aboard." >> $chat; sleep 3
ax press "Crew"; shot 4-crew; echo clip-before | pbcopy; ax press "Copy /plank"; echo "CLIPBOARD: $(pbpaste)"; shot 5-copied
ax press "Settings"; echo "SAYS: $($W/ax $pid text | head -c 3000)"; shot 6-settings
open -a TextEdit; sleep 3; echo "WINDOWS, another app in front:"; $W/wins
echo "IDLE CPU:"; ps -o %cpu,rss,command -p $pid
true
