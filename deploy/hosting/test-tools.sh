#!/usr/bin/env bash
# Source this in an ephemeral Linux amd64 runner. Keep downloads inside its temp directory.
set -euo pipefail
tool_dir="${RUNNER_TEMP:-$PWD/.local}/courses-test-tools"
mkdir -p "$tool_dir"
export PATH="$tool_dir/bin:$tool_dir:$HOME/.local/bin:$PATH"
download() {
  curl -fsSL --retry 3 "$1" -o "$tool_dir/$2"
  echo "$3  $tool_dir/$2" | sha256sum -c -
}
case "$1" in
 backup)
   if ! command -v age-keygen >/dev/null; then
     download https://github.com/FiloSottile/age/releases/download/v1.3.1/age-v1.3.1-linux-amd64.tar.gz age.tgz bdc69c09cbdd6cf8b1f333d372a1f58247b3a33146406333e30c0f26e8f51377
     tar xzf "$tool_dir/age.tgz" -C "$tool_dir" --strip-components=1 age/age age/age-keygen
   fi
   if ! command -v aws >/dev/null; then
     python3 -m pip install --target "$tool_dir/awscli" awscli==1.42.69
     cat > "$tool_dir/aws" <<'WRAPPER'
#!/bin/sh
export PYTHONPATH="$(dirname "$0")/awscli"
exec python3 -m awscli "$@"
WRAPPER
     chmod +x "$tool_dir/aws"
   fi
   ;;
 chart)
   if ! command -v helm >/dev/null; then
     download https://get.helm.sh/helm-v3.18.6-linux-amd64.tar.gz helm.tgz 3f43c0aa57243852dd542493a0f54f1396c0bc8ec7296bbb2c01e802010819ce
     tar xzf "$tool_dir/helm.tgz" -C "$tool_dir" --strip-components=1 linux-amd64/helm
   fi
   if ! command -v kubectl >/dev/null; then
     download https://dl.k8s.io/release/v1.35.0/bin/linux/amd64/kubectl kubectl a2e984a18a0c063279d692533031c1eff93a262afcc0afdc517375432d060989
     chmod +x "$tool_dir/kubectl"
   fi
   ;;
esac
