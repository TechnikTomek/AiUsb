#!/bin/bash
# AiUsb — uruchamia lokalne AI z pendrive'a (macOS, Apple Silicon)
cd "$(dirname "$0")/aiusb" || exit 1
ENGINE="engine/macos-arm64"
clear
printf "\n   \033[1;36mAiUsb\033[0m  ·  Twoje AI na pendrivie\n\n"
if [ "$(uname -m)" != "arm64" ]; then
  osascript -e 'display alert "AiUsb" message "Ten pendrive działa na Macach z procesorem Apple (M1, M2, M3, M4…)."' >/dev/null
  exit 1
fi
xattr -dr com.apple.quarantine "$ENGINE" 2>/dev/null
chmod +x "$ENGINE"/llama-server 2>/dev/null
PORT=8765
while lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT+1)); done
LOG="${TMPDIR:-/tmp}/aiusb.log"
"$ENGINE/llama-server" --models-dir models --models-max 1 --path ui \
  --host 127.0.0.1 --port $PORT -c 8192 --jinja >"$LOG" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; exit' EXIT INT TERM HUP
printf "   Uruchamiam silnik AI"
for i in $(seq 1 120); do
  curl -s "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break
  kill -0 $PID 2>/dev/null || { printf "\n\n   Błąd silnika. Log: %s\n" "$LOG"; tail -20 "$LOG"; read -r; exit 1; }
  printf "."; sleep 0.5
done
open "http://127.0.0.1:$PORT/"
printf "\n\n   \033[1;32m✓ Gotowe!\033[0m Czat działa pod adresem http://127.0.0.1:%s\n" $PORT
printf "   Wszystko działa offline, na Twoim komputerze.\n\n"
printf "   Zamknij to okno (lub ⌘Q w Terminalu), aby wyłączyć AiUsb.\n\n"
wait $PID
