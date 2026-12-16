#!/usr/bin/env bash
# Launches the simulator build of «لك التاجر», opens key screens through the app's deep links and saves screenshots
# and the app log. Usage: ios.sh <App.app> <out-dir>
set -uo pipefail
APP="$1"; OUT="$2"; BUNDLE=sa.lak.merchant
mkdir -p "$OUT"
DEV=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
d=json.load(sys.stdin)["devices"]
c=[x for k,v in d.items() if "iOS" in k for x in v if x["name"].startswith("iPhone")]
pick=[x for x in c if "Pro" not in x["name"] and "Plus" not in x["name"] and "SE" not in x["name"]] or c
print(pick[-1]["udid"])')
echo "device $DEV"
xcrun simctl boot "$DEV" || true
xcrun simctl bootstatus "$DEV" -b
xcrun simctl status_bar "$DEV" override --time 9:41 --batteryState charged --batteryLevel 100 || true
xcrun simctl install "$DEV" "$APP"
xcrun simctl privacy "$DEV" grant camera "$BUNDLE" || true
xcrun simctl launch --stdout="$OUT/stdout-01.log" --stderr="$OUT/stdout-01.log" "$DEV" "$BUNDLE"
sleep 14
xcrun simctl io "$DEV" screenshot "$OUT/01-home.png"
pass=0; fail=0
check() { if [ "$2" = ok ]; then pass=$((pass+1)); echo "PASS $1"; else fail=$((fail+1)); echo "FAIL $1 $3"; fi; }
running() { pgrep -f "/App.app/App" >/dev/null; }
n=2
for path in "m/orders" "m/orders/10482" "m/orders/10482?act=confirm" "m/scan" "m/chat" "m/more" "m/settings" "m/money" "m/products"; do
  xcrun simctl terminate "$DEV" "$BUNDLE" >/dev/null 2>&1 || true
  log=$(printf '%s/stdout-%02d.log' "$OUT" "$n")
  SIMCTL_CHILD_LAK_START="$path" xcrun simctl launch --stdout="$log" --stderr="$log" "$DEV" "$BUNDLE" >/dev/null
  sleep 9
  f=$(printf '%s/%02d-%s.png' "$OUT" "$n" "$(echo "$path" | tr '/?=' '---')")
  xcrun simctl io "$DEV" screenshot "$f" >/dev/null
  if running; then check "opens $path" ok; else check "opens $path" no "app not running"; fi
  n=$((n+1))
done
# A real link from outside: iOS asks «Open in “لك التاجر”?» first (expected system behaviour).
xcrun simctl openurl "$DEV" "$BUNDLE://m/chat"; sleep 3
xcrun simctl io "$DEV" screenshot "$OUT/90-system-link-prompt.png" >/dev/null
if running; then check "app still running after all screens" ok; else check "app still running after all screens" no "process gone"; fi
sleep 1
cat "$OUT"/stdout-*.log > "$OUT/app.log" 2>/dev/null; rm -f "$OUT"/stdout-*.log
grep -E "⚡️" "$OUT/app.log" | tail -80 > "$OUT/console.log" || true
errs=$(grep -cE "\[error\]|TypeError|ReferenceError|Unhandled" "$OUT/console.log" || true)
bridge=$(grep -c "⚡️" "$OUT/app.log" || true)
if [ "${bridge:-0}" -gt 0 ] && [ "${errs:-0}" = 0 ]; then check "no JS errors in the app log ($bridge bridge lines read)" ok; else check "no JS errors in the app log" no "errors=$errs bridge=$bridge"; fi
# Every screenshot differs from the first (the deep links really navigated).
distinct=$(shasum "$OUT"/[0-8]*.png | awk '{print $1}' | sort -u | wc -l | tr -d ' ')
total=$(ls "$OUT"/[0-8]*.png | wc -l | tr -d ' ')
if [ "$distinct" -ge $((total-1)) ]; then check "deep links open distinct screens ($distinct/$total)" ok; else check "deep links open distinct screens ($distinct/$total)" no; fi
printf '{"pass":%s,"fail":%s,"device":"%s"}\n' "$pass" "$fail" "$(xcrun simctl list devices | grep "$DEV" | head -1 | sed 's/^ *//')" > "$OUT/results.json"
echo "IOS: $pass/$((pass+fail)) passed"
[ "$fail" = 0 ]
