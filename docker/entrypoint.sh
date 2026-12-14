#!/bin/sh
# Hämtar senaste versionen från GitHub och kollar efter uppdateringar var UPDATE_EVERY:e sekund.
# Ändras bara spelet (public/) räcker det att ladda om sidan. Ändras server.js startas servern om.
REPO="${REPO:-https://github.com/Zylon93/morkskogen.git}"
BRANCH="${BRANCH:-main}"
EVERY="${UPDATE_EVERY:-120}"
URL="$REPO"
if [ -n "$GITHUB_TOKEN" ] && [ "${REPO#https://}" != "$REPO" ]; then URL="https://x-access-token:${GITHUB_TOKEN}@${REPO#https://}"; fi
DIR=/data/repo
rm -rf "$DIR"
if git clone -q --depth 1 --branch "$BRANCH" "$URL" "$DIR" 2>/dev/null; then
  echo "Hämtade senaste versionen från GitHub ($(git -C "$DIR" rev-parse --short HEAD))"
else
  echo "Kunde inte hämta från GitHub (saknas GITHUB_TOKEN?). Kör den inbyggda versionen."
  mkdir -p "$DIR" && cp -r /app/. "$DIR"
fi
cd "$DIR"
if [ -d .git ]; then
  (
    while true; do
      sleep "$EVERY"
      git fetch -q --depth 1 origin "$BRANCH" 2>/dev/null || continue
      [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] && continue
      if git diff --quiet HEAD FETCH_HEAD -- server.js; then RESTART=0; else RESTART=1; fi
      git reset -q --hard FETCH_HEAD
      echo "Uppdaterad till $(git rev-parse --short HEAD)"
      [ "$RESTART" = 1 ] && pkill -f "node server.js"
    done
  ) &
fi
while true; do
  node server.js
  echo "Servern startar om…"
  sleep 1
done
