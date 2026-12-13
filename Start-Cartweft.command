#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.hermes/node/bin:$PATH"
if ! command -v node >/dev/null; then
 echo "Install Node.js 22.18 or newer from https://nodejs.org/"
 exit 1
fi
export HOST=127.0.0.1 PORT=3100
url="http://127.0.0.1:$PORT"
if curl -fsS "$url/api/config" | grep -q '"available"'; then
 open "$url"
 exit 0
fi
node server.js &
pid=$!
trap 'kill "$pid" 2>/dev/null' EXIT
for n in {1..40}; do
 kill -0 "$pid" 2>/dev/null || exit 1
 if curl -fsS "$url/api/config" 2>/dev/null | grep -q '"available"'; then
  open "$url"
  break
 fi
 sleep .25
done
wait "$pid"
