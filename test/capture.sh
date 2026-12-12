#!/usr/bin/env bash
# Browser renders: headless shell, 1280x720, via ?shot= staging.
# Writes JPEGs to screenshots/ and prints one status line per shot.
set -u
cd "$(dirname "$0")/.."
SHELL_BIN="$HOME/.cache/ms-playwright/chromium_headless_shell-1193/chrome-linux/headless_shell"
PORT=8321
node serve.ts --port "$PORT" >/tmp/lm-serve.log 2>&1 &
SERVE_PID=$!
trap 'kill $SERVE_PID 2>/dev/null' EXIT
sleep 1

mkdir -p screenshots
declare -A SHOTS=( [cover]=1-cover [door]=2-door [wisp]=3-wisp [win]=4-win )
fail=0
for shot in cover door wisp win; do
  png="/tmp/lm-$shot.png"
  "$SHELL_BIN" --headless --disable-gpu --no-sandbox \
    --window-size=1280,720 --virtual-time-budget=12000 \
    --screenshot="$png" "http://127.0.0.1:$PORT/?shot=$shot" >/dev/null 2>&1
  dom=$("$SHELL_BIN" --headless --disable-gpu --no-sandbox \
    --window-size=1280,720 --virtual-time-budget=12000 \
    --dump-dom "http://127.0.0.1:$PORT/?shot=$shot" 2>/dev/null)
  line=$(echo "$dom" | grep -o '<div id="status">[^<]*' | sed 's/<div id="status">//')
  echo "$shot: $line"
  case "$line" in *errors=0*) ;; *) echo "  ^^ ERRORS NONZERO"; fail=1;; esac
  python3 - "$png" "screenshots/${SHOTS[$shot]}.jpg" <<'PY'
import sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src)
print(f"  png {im.size} mode={im.mode}")
im.convert('RGB').save(dst, 'JPEG', quality=82)
PY
  sz=$(stat -c%s "screenshots/${SHOTS[$shot]}.jpg")
  echo "  jpg ${sz} bytes (cap 262144)"
  [ "$sz" -gt 262144 ] && { echo "  ^^ OVER CAP"; fail=1; }
done

# Title screen loads clean too (no ?shot=).
dom=$("$SHELL_BIN" --headless --disable-gpu --no-sandbox \
  --window-size=1280,720 --virtual-time-budget=8000 \
  --dump-dom "http://127.0.0.1:$PORT/" 2>/dev/null)
line=$(echo "$dom" | grep -o '<div id="status">[^<]*' | sed 's/<div id="status">//')
echo "title: $line"
case "$line" in screen=title*errors=0*) ;; *) echo "  ^^ TITLE PROBLEM"; fail=1;; esac

exit $fail
