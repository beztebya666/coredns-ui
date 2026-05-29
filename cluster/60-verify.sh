#!/usr/bin/env bash
# 60 - Verify the cluster: node Ready + all control-plane components present.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export KUBECONFIG=/etc/kubernetes/admin.conf

echo "===== [60] Waiting for node to become Ready (up to 5m) ====="
kubectl wait --for=condition=Ready node --all --timeout=300s || true

echo "===== [60] Waiting for core deployments ====="
kubectl -n kube-system rollout status deploy/coredns --timeout=180s || true

echo; echo "===== NODES ====="
kubectl get nodes -o wide

echo; echo "===== CONTROL-PLANE & SYSTEM PODS ====="
kubectl get pods -n kube-system -o wide

echo; echo "===== COMPONENT CHECKLIST ====="
need="kube-apiserver kube-controller-manager kube-scheduler etcd kube-proxy coredns calico-node calico-kube-controllers"
for c in $need; do
  n=$(kubectl get pods -A --no-headers 2>/dev/null | grep -c "$c" || true)
  if [ "$n" -gt 0 ]; then echo "  [OK]   $c  (${n} pod(s))"; else echo "  [MISS] $c"; fi
done

echo; echo "===== componentstatuses (legacy) ====="
kubectl get componentstatuses 2>/dev/null || true

echo; echo "===== crictl pods (CRI level) ====="
crictl pods 2>/dev/null | head -20 || true

echo "[60] done."
