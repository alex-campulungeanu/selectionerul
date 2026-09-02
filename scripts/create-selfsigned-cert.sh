#!/usr/bin/env bash
#
# Creates a self-signed code signing certificate for Selectionerul.
#
#   ./scripts/create-selfsigned-cert.sh
#
# This is enough to satisfy Squirrel.Mac's update signature check, which is what
# makes auto-update work. It is NOT enough for Gatekeeper: the app still needs
# `xattr -cr /Applications/Selectionerul.app` on first install, because a
# self-signed build cannot be notarized.
#
# Outputs go to ~/.selectionerul-signing/ (mode 600). Nothing is printed to
# stdout, so it is safe to run with the output visible.

set -euo pipefail

CERT_NAME="${CERT_NAME:-Selectionerul Self Signed}"
OUT_DIR="${OUT_DIR:-$HOME/.selectionerul-signing}"
DAYS="${DAYS:-3650}"

# macOS ships LibreSSL, which writes PKCS#12 files the keychain can import.
# Homebrew's OpenSSL 3 defaults to ciphers `security import` rejects.
OPENSSL=/usr/bin/openssl

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"

printf 'Choose a password for the exported .p12 (you will need it for CI): '
read -rs P12_PASSWORD
echo
printf 'Confirm password: '
read -rs P12_PASSWORD_CONFIRM
echo

if [ "$P12_PASSWORD" != "$P12_PASSWORD_CONFIRM" ]; then
  echo "Passwords do not match." >&2
  exit 1
fi
if [ -z "$P12_PASSWORD" ]; then
  echo "Password must not be empty; electron-builder requires one." >&2
  exit 1
fi

cat > "$TMP/openssl.cnf" <<EOF
[req]
distinguished_name = dn
x509_extensions = v3_code_sign
prompt = no

[dn]
CN = ${CERT_NAME}
O = ${CERT_NAME}

[v3_code_sign]
basicConstraints = critical,CA:false
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
EOF

echo "==> Generating key and certificate"
"$OPENSSL" req -x509 -newkey rsa:2048 -nodes \
  -keyout "$TMP/key.pem" -out "$TMP/cert.pem" \
  -days "$DAYS" -config "$TMP/openssl.cnf" 2>/dev/null

echo "==> Exporting .p12"
"$OPENSSL" pkcs12 -export \
  -inkey "$TMP/key.pem" -in "$TMP/cert.pem" \
  -name "$CERT_NAME" \
  -out "$OUT_DIR/cert.p12" \
  -passout "pass:${P12_PASSWORD}" 2>/dev/null

echo "==> Importing into the login keychain"
security import "$OUT_DIR/cert.p12" \
  -k "$HOME/Library/Keychains/login.keychain-db" \
  -P "$P12_PASSWORD" \
  -T /usr/bin/codesign \
  -T /usr/bin/security >/dev/null

# Untrusted certs are hidden from `find-identity -v -p codesigning`, so
# electron-builder would not see this one. Expect a GUI auth prompt here.
echo "==> Marking the certificate as trusted (macOS will ask for your password)"
security add-trusted-cert \
  -r trustRoot \
  -k "$HOME/Library/Keychains/login.keychain-db" \
  "$TMP/cert.pem"

cp "$TMP/cert.pem" "$OUT_DIR/cert.pem"
base64 < "$OUT_DIR/cert.p12" > "$OUT_DIR/cert.p12.base64"
chmod 600 "$OUT_DIR/cert.p12" "$OUT_DIR/cert.p12.base64" "$OUT_DIR/cert.pem"

echo
echo "Done. Identity installed as: ${CERT_NAME}"
security find-identity -v -p codesigning | grep -F "$CERT_NAME" || {
  echo "WARNING: identity not listed by codesign. Trust may not have been applied." >&2
  exit 1
}

cat <<EOF

Files written to ${OUT_DIR}:
  cert.p12          the certificate + private key
  cert.p12.base64   same file, base64 encoded, for the CI secret
  cert.pem          public certificate only

Next steps
  1. Local signed build:
       CSC_NAME="${CERT_NAME}" npm run dist

  2. GitHub Actions. Add these repository secrets
     (Settings > Secrets and variables > Actions):

       MAC_CERT_P12        copy with:  pbcopy < ${OUT_DIR}/cert.p12.base64
       MAC_CERT_PASSWORD   the password you just chose

Keep cert.p12 backed up. Losing it means future releases are signed by a
different identity, and already-installed copies will refuse to auto-update.
EOF
