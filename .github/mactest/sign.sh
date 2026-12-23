# Signs the app with Barnacle's own certificate ($CERT: private key and certificate, as text). Usage: sign.sh <app>
# Without $CERT, with one made on the spot, only to test.
set -euo pipefail
T=$(mktemp -d); trap 'security delete-keychain "$T/k.keychain" 2>/dev/null || true; rm -rf "$T"' EXIT; umask 077
if [ -n "${CERT:-}" ]; then printf '%s\n' "$CERT" > "$T/all.pem"; else
  printf '[req]\ndistinguished_name=d\nx509_extensions=e\nprompt=no\n[d]\nCN=Barnacle test\n[e]\nbasicConstraints=critical,CA:false\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=critical,codeSigning\n' > "$T/c.cnf"
  /usr/bin/openssl req -x509 -newkey rsa:2048 -sha256 -days 30 -nodes -keyout "$T/k.pem" -out "$T/c.pem" -config "$T/c.cnf" 2>/dev/null
  cat "$T/k.pem" "$T/c.pem" > "$T/all.pem"; echo "Signing with a test certificate."
fi
P=$(/usr/bin/openssl rand -hex 16)
/usr/bin/openssl pkcs12 -export -in "$T/all.pem" -out "$T/id.p12" -passout "pass:$P"
security create-keychain -p "$P" "$T/k.keychain"; security unlock-keychain -p "$P" "$T/k.keychain"
security import "$T/id.p12" -k "$T/k.keychain" -P "$P" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$P" "$T/k.keychain" >/dev/null
security list-keychains -d user -s "$T/k.keychain" login.keychain
hash=$(/usr/bin/openssl x509 -in "$T/all.pem" -noout -fingerprint -sha1 | sed 's/.*=//; s/://g')
codesign --force --timestamp=none --sign "$hash" --keychain "$T/k.keychain" "$1"
codesign --verify --strict --verbose=2 "$1"
codesign -d -r- "$1"
