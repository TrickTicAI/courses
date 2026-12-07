#!/usr/bin/env bash
# Only the disposable cluster and its own kubeconfig are accessed.
set -euo pipefail
image=${1:?local candidate image}
if [[ -d $image ]]; then
  bundle=$(realpath "$image")
  docker load -i "$bundle/runtime-amd64.tar.gz"
  image=$(cat "$bundle/image-amd64.id")
fi
root=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
unset KUBERNETES_SERVICE_HOST KUBERNETES_SERVICE_PORT
export HELM_NAMESPACE=default
export KUBECONFIG="$tmp/kubeconfig"
name="courses-$(openssl rand -hex 5)"
export KIND_EXPERIMENTAL_DOCKER_NETWORK="$name"
source "$root/test-tools.sh" chart
kind_bin=$(command -v kind || true)
cleanup() {
  [[ -z ${forward:-} ]] || kill "$forward" 2>/dev/null || true
  if [[ -x $kind_bin ]]; then
    "$kind_bin" delete cluster --name "$name" --kubeconfig "$KUBECONFIG" || docker rm -fv "$name-control-plane"
  fi
  docker network rm "$name" >/dev/null 2>&1 || true
  docker image rm "$name-runtime:local" "$name-db:local" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
if [[ -z $kind_bin ]]; then
  kind_bin="$tmp/kind"
  curl -fsSL --retry 3 https://kind.sigs.k8s.io/dl/v0.31.0/kind-linux-amd64 -o "$kind_bin"
  echo "eb244cbafcc157dff60cf68693c14c9a75c4e6e6fedaf9cd71c58117cb93e3fa  $kind_bin" | sha256sum -c -
  chmod +x "$kind_bin"
fi
docker network create "$name" >/dev/null
"$kind_bin" create cluster --name "$name" --kubeconfig "$KUBECONFIG" --wait 150s \
  --image kindest/node:v1.35.0@sha256:452d707d4862f52530247495d180205e029056831160e22870e37e3f6c1ac31f
postgres=postgres:18.7-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71
docker pull "$postgres"
docker tag "$image" "$name-runtime:local"
docker tag "$postgres" "$name-db:local"
"$kind_bin" load docker-image --name "$name" "$name-runtime:local" "$name-db:local"
helm install --namespace default --kubeconfig "$KUBECONFIG" school "$root/chart" --set image="$name-runtime:local",postgresImage="$name-db:local",imagePullPolicy=Never --wait --timeout 5m
kubectl --namespace default port-forward --address 127.0.0.1 service/school :3000 >"$tmp/forward.log" 2>&1 &
forward=$!
python3 - "$tmp/forward.log" <<'PY'
import base64,json,re,subprocess,sys,time,urllib.request
from pathlib import Path
deadline=time.monotonic()+45
while True:
    m=re.search(r'127\.0\.0\.1:(\d+)',Path(sys.argv[1]).read_text())
    if m: break
    if time.monotonic()>deadline: raise RuntimeError("Port forwarding did not start")
    time.sleep(.1)
url="http://127.0.0.1:"+m[1]
assert b"<form" in urllib.request.urlopen(url+"/en/setup").read()
status=json.load(urllib.request.urlopen(url+"/api/setup/status"))
assert status["state"]=="unclaimed" and status["codeConfigured"]
code=base64.b64decode(subprocess.check_output(["kubectl","--namespace","default","get","secret","school-bootstrap","-o","jsonpath={.data.SETUP_CODE}"])).decode()
body=json.dumps(dict(code=code,email="owner@example.invalid",password="fixture-"+code,name="Owner")).encode()
req=urllib.request.Request(url+"/api/setup/claim",data=body,headers={"Content-Type":"application/json"})
assert urllib.request.urlopen(req).status==201
print("Local Kubernetes chart reached the wizard and accepted the generated setup code.")
PY
# Uploads must survive a new pod, and the worker must see what the app staged.
marker="media-$(openssl rand -hex 6)"
kubectl --namespace default exec deployment/school-app -c app -- sh -ec "echo $marker > /var/lib/courses/media/$marker"
kubectl --namespace default rollout restart deployment/school-app
kubectl --namespace default rollout status deployment/school-app --timeout 5m
[[ $(kubectl --namespace default exec deployment/school-app -c worker -- cat "/var/lib/courses/media/$marker") == "$marker" ]]
echo "The media volume kept a file across a new pod and is shared by the app and worker."
