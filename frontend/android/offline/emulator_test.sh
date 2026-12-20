#!/usr/bin/env bash
# The offline Android app on the workflow's emulator (ADR-196): install it, open it, and ask the
# server inside it over adb. Proves on a real Android that Python, the native packages, the
# migrations and the server start, and that a shop can be made and logged into.
#   emulator_test.sh <apk>
set -uo pipefail

APK=$1
PKG=pk.mobileshop.offline
PORT=18787
BASE=http://127.0.0.1:$PORT

fail() {
  echo "::error::$1"
  echo "--- start-error.txt ---"
  adb shell run-as $PKG cat files/mobileshop/start-error.txt 2>/dev/null || echo "(none)"
  echo "--- logcat (the app, python, crashes) ---"
  adb logcat -d -t 4000 | grep -E "MobileShopServer|python\.|chaquopy|AndroidRuntime|FATAL|$PKG" | tail -200
  exit 1
}

adb install -r "$APK" || fail "the APK did not install"
adb logcat -c
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null || fail "the app did not open"
adb forward tcp:$PORT tcp:$PORT

echo "waiting for the server inside the app"
up=""
for i in $(seq 1 150); do
  if curl -fsS -m 3 "$BASE/health" >/dev/null 2>&1; then up=$i; break; fi
  sleep 2
done
[ -n "$up" ] || fail "the server did not answer /health within 5 minutes"
echo "server answered after about $((up * 2)) seconds"

curl -fsS -m 20 "$BASE/api/v1/public/info" || fail "public info did not answer"
echo

# a new shop, then a login with its password: bcrypt, the tokens, SQLite writes
SIGNUP='{"shop_name":"Emulator Mobile","owner_name":"Owner","phone":"03001234567","password":"secret123"}'
code=$(curl -sS -m 120 -o /tmp/signup.json -w '%{http_code}' -H 'Content-Type: application/json' -d "$SIGNUP" "$BASE/api/v1/auth/signup")
[ "$code" = "201" ] || { head -c 600 /tmp/signup.json; echo; fail "sign-up answered $code"; }
LOGIN='{"phone":"03001234567","password":"secret123"}'
code=$(curl -sS -m 120 -o /tmp/login.json -w '%{http_code}' -H 'Content-Type: application/json' -H 'Origin: http://localhost' -d "$LOGIN" "$BASE/api/v1/auth/login")
[ "$code" = "200" ] || { head -c 600 /tmp/login.json; echo; fail "login answered $code"; }
grep -q '"tokens"' /tmp/login.json || fail "the login answer has no tokens"

# the app's screen came past the wait screen (the page is drawn by the WebView)
sleep 5
adb shell dumpsys activity activities | grep -q "$PKG" || fail "the app is no longer open"
# closing and opening again must find the shop that was made
adb shell am force-stop $PKG
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
up=""
for i in $(seq 1 90); do
  if curl -fsS -m 3 "$BASE/health" >/dev/null 2>&1; then up=$i; break; fi
  sleep 2
done
[ -n "$up" ] || fail "the server did not come back after the app was closed"
echo "second start answered after about $((up * 2)) seconds"
code=$(curl -sS -m 120 -o /tmp/login2.json -w '%{http_code}' -H 'Content-Type: application/json' -d "$LOGIN" "$BASE/api/v1/auth/login")
[ "$code" = "200" ] || { head -c 600 /tmp/login2.json; echo; fail "after a restart the login answered $code (the data was not kept)"; }
echo "offline app: server up, shop made, login works, data kept across a restart"
