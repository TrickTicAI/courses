#!/usr/bin/env bash
set -euo pipefail
# Use the isolated test app as the upstream. Compose's exact proxy command
# uses a local hostname so Caddy's automatic HTTPS uses its private CA.
project=${1:?installation project}
app_port=${2:?internal app port}
image=$(awk '/image: caddy:/ { print $2 }' "$(dirname "$0")/https.yaml")
artifacts=$(mktemp -d)
cid=$(docker run -d --network "${project}_default" -p '127.0.0.1::443' \
  --tmpfs /data --tmpfs /config "$image" caddy reverse-proxy --from localhost --to "http://app:$app_port")
trap 'docker rm -fv "$cid" >/dev/null; rm -rf -- "$artifacts"' EXIT
port=$(docker port "$cid" 443/tcp | cut -d: -f2)
url="https://localhost:$port/api/health/ready"
curl -ksSf --retry-all-errors --retry 6 --retry-max-time 45 --resolve "localhost:$port:127.0.0.1" "$url" >/dev/null
cert=$(docker exec "$cid" find /data /config /root -name root.crt -print | head -1)
test -n "$cert"
docker exec "$cid" cat "$cert" > "$artifacts/root.crt"
curl -fsS --resolve "localhost:$port:127.0.0.1" --cacert "$artifacts/root.crt" "$url" | python3 -c 'import json, sys; assert json.load(sys.stdin) == {"ready": True}'
echo 'Verified TLS with generated local CA, hostname validation and the real app readiness response.'
