set -x
cd .github/mactest
javac -d /tmp/si StandIn.java && (java -cp /tmp/si StandIn & ); sleep 6
swiftc probe.swift -o /tmp/probe
echo "=== probe started by the runner (which GitHub gives permissions to)"; (cd /tmp; perl -e 'alarm 60; exec @ARGV' /tmp/probe /tmp/with.txt); cat /tmp/with.txt
mkdir -p /tmp/Probe.app/Contents/MacOS; cp /tmp/probe /tmp/Probe.app/Contents/MacOS/Probe
cat > /tmp/Probe.app/Contents/Info.plist <<P
<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>Probe</string><key>CFBundleIdentifier</key><string>here.barnacle.probe</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>
P
codesign -s - -f /tmp/Probe.app
echo "=== the same as its own app, with no permissions"; open /tmp/Probe.app --args /tmp/without.txt; sleep 25; cat /tmp/without.txt
echo "=== what the stand-in game received"; cat /tmp/standin.log
screencapture -x /tmp/shots/standin.png || true
