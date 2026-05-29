#!/usr/bin/env bash
# Build coredns-ui, import it into containerd (k8s.io namespace), install Traefik,
# and deploy. Run on the VM (k8s-worker) as a sudo-capable user.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

SRC=/mnt/hgfs/SharedLibrary/coredns-ui
BUILD=$HOME/cdui-build
IMG=coredns-ui:1.0
IMG_REF=docker.io/library/coredns-ui:1.0
TRAEFIK_IMG=docker.io/library/traefik:v2.11
KC="sudo kubectl --kubeconfig /etc/kubernetes/admin.conf"
NODE_IP=$(hostname -I | awk '{print $1}')

echo "===== [1/8] Staging build context (strip CRLF) ====="
rm -rf "$BUILD"; mkdir -p "$BUILD"
cp -r "$SRC/app" "$BUILD/app"
cp -r "$SRC/deploy" "$BUILD/deploy"
find "$BUILD" -type f \( -name '*.go' -o -name 'Dockerfile' -o -name 'go.mod' -o -name 'go.sum' \
  -o -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.yaml' -o -name '*.sh' \) \
  -exec sed -i 's/\r$//' {} +
echo "staged at $BUILD"

echo "===== [2/8] Starting docker (temporary, for build only) ====="
sudo systemctl start docker
for i in $(seq 1 30); do sudo docker info >/dev/null 2>&1 && break; sleep 1; done
sudo docker version --format '{{.Server.Version}}' | sed 's/^/docker server /'

echo "===== [3/8] docker build $IMG ====="
sudo docker build -t "$IMG" "$BUILD/app"

echo "===== [4/8] Import image into containerd namespace k8s.io ====="
sudo docker save "$IMG" | sudo ctr -n k8s.io images import -
sudo ctr -n k8s.io images ls | grep -E 'coredns-ui' || { echo "import failed"; exit 1; }

echo "===== [5/8] Stop docker, restore FORWARD policy ====="
sudo systemctl stop docker docker.socket 2>/dev/null || true
sudo systemctl disable docker 2>/dev/null || true
sudo iptables -P FORWARD ACCEPT 2>/dev/null || true
sudo ip link delete docker0 2>/dev/null || true
# nudge calico/kube-proxy to re-sync iptables after docker touched them
$KC -n kube-system delete pod -l k8s-app=calico-node --grace-period=10 >/dev/null 2>&1 || true

echo "===== [6/8] Pre-pull Traefik image ====="
sudo crictl pull "$TRAEFIK_IMG" || echo "(traefik pull will be retried by kubelet)"

echo "===== [7/8] Apply manifests ====="
$KC apply -f "$BUILD/deploy/traefik/traefik.yaml"
$KC apply -f "$BUILD/deploy/00-namespace.yaml"
$KC apply -f "$BUILD/deploy/10-rbac.yaml"
$KC apply -f "$BUILD/deploy/20-deployment.yaml"
$KC apply -f "$BUILD/deploy/40-ingress.yaml"
# image tag is unchanged + imagePullPolicy:Never, so force pods to pick up the freshly-imported image
$KC -n coredns-ui rollout restart deploy/coredns-ui || true

echo "===== [8/8] Wait for rollouts ====="
$KC -n traefik rollout status deploy/traefik --timeout=180s || true
$KC -n coredns-ui rollout status deploy/coredns-ui --timeout=180s || true

# coredns-ui recreated its dnstap unix socket on restart; if tracing is enabled,
# bounce CoreDNS so it reconnects to the fresh socket.
if $KC -n kube-system get cm coredns -o jsonpath='{.data.Corefile}' 2>/dev/null | grep -q 'dnstap '; then
  echo "===== dnstap enabled -> restarting CoreDNS to reconnect to the new socket ====="
  $KC -n kube-system rollout restart deploy/coredns >/dev/null 2>&1 || true
  $KC -n kube-system rollout status deploy/coredns --timeout=120s || true
fi

# convenience hostname on the node itself
if ! grep -q 'coredns-ui.local' /etc/hosts; then
  echo "$NODE_IP coredns-ui.local" | sudo tee -a /etc/hosts >/dev/null
fi

echo
echo "============================================================"
echo " coredns-ui deployed."
echo "   URL (node IP):   http://$NODE_IP/"
echo "   URL (hostname):  http://coredns-ui.local/   (add to your hosts file)"
echo "   Traefik dash:    http://$NODE_IP:8080/dashboard/"
echo "============================================================"
$KC -n coredns-ui get pods,svc,ingress
$KC -n traefik get pods
