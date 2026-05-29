#!/usr/bin/env bash
# 50 - Install Calico CNI (v3.25.2, compatible with k8s 1.23 / kernel 3.10).
# Pod CIDR is forced to 10.244.0.0/16 so it does NOT clash with the host LAN
# (192.168.1.0/24) or virbr0 (192.168.122.0/24). Autodetection is pinned to ens33.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export KUBECONFIG=/etc/kubernetes/admin.conf

CALICO_VER="v3.25.2"
POD_CIDR="10.244.0.0/16"
NIC="ens33"
TMP=$(mktemp -d)

echo "===== [50] Downloading Calico ${CALICO_VER} manifest ====="
curl -fL --retry 3 -o "$TMP/calico.yaml" \
  "https://raw.githubusercontent.com/projectcalico/calico/${CALICO_VER}/manifests/calico.yaml"

echo "===== [50] Setting pod CIDR to ${POD_CIDR} in manifest ====="
sed -ri "s|^( *)# - name: CALICO_IPV4POOL_CIDR|\1- name: CALICO_IPV4POOL_CIDR|" "$TMP/calico.yaml"
sed -ri "s|^( *)#   value: \"192.168.0.0/16\"|\1  value: \"${POD_CIDR}\"|"  "$TMP/calico.yaml"
echo "  CIDR lines now:"; grep -nA1 'CALICO_IPV4POOL_CIDR' "$TMP/calico.yaml" | head -4

echo "===== [50] Validating manifest ====="
kubectl apply --dry-run=client -f "$TMP/calico.yaml" >/dev/null

echo "===== [50] Applying Calico ====="
kubectl apply -f "$TMP/calico.yaml"

echo "===== [50] Pinning IP autodetection to ${NIC} (avoid virbr0/docker0) ====="
kubectl -n kube-system set env daemonset/calico-node IP_AUTODETECTION_METHOD="interface=${NIC}"

rm -rf "$TMP"
echo "===== [50] Waiting for calico-node to roll out (up to 5m) ====="
kubectl -n kube-system rollout status daemonset/calico-node --timeout=300s || true
echo "[50] done."
