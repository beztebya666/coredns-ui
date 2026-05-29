#!/usr/bin/env bash
# 00 - Remove k3s and clean up old Kubernetes / CNI leftovers.
# This VM previously ran k3s (flannel) and a half-finished kubeadm v1.23 attempt
# (certs for 192.168.1.31). We wipe all of it so kubeadm can start clean.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

echo "===== [00] Stopping & uninstalling k3s ====="
if [ -x /usr/local/bin/k3s-killall.sh ]; then
  /usr/local/bin/k3s-killall.sh || true
fi
if [ -x /usr/local/bin/k3s-uninstall.sh ]; then
  /usr/local/bin/k3s-uninstall.sh || true
elif [ -x /usr/local/bin/k3s-agent-uninstall.sh ]; then
  /usr/local/bin/k3s-agent-uninstall.sh || true
fi
systemctl disable --now k3s 2>/dev/null || true
systemctl disable --now k3s-agent 2>/dev/null || true
rm -rf /var/lib/rancher /etc/rancher /var/lib/kubelet/pods 2>/dev/null || true

echo "===== [00] Stopping & disabling docker (not needed; using containerd CRI) ====="
systemctl disable --now docker 2>/dev/null || true
systemctl disable --now docker.socket 2>/dev/null || true

echo "===== [00] Removing stale network interfaces ====="
for ifc in cni0 flannel.1 docker0 kube-ipvs0 tunl0 vxlan.calico; do
  if ip link show "$ifc" >/dev/null 2>&1; then
    echo "  deleting $ifc"
    ip link set "$ifc" down 2>/dev/null || true
    ip link delete "$ifc" 2>/dev/null || true
  fi
done
# stray veth pairs left by k3s/flannel
for v in $(ip -o link show 2>/dev/null | awk -F': ' '/veth/{print $2}' | cut -d'@' -f1); do
  ip link delete "$v" 2>/dev/null || true
done

echo "===== [00] Removing old CNI config & state ====="
rm -rf /etc/cni/net.d/* 2>/dev/null || true
rm -rf /var/lib/cni/* 2>/dev/null || true
rm -rf /run/flannel 2>/dev/null || true
rm -f  /run/xtables.lock 2>/dev/null || true

echo "===== [00] Removing leftover kubeadm state from previous (192.168.1.31) cluster ====="
# real reset happens in step 40; here we just drop obvious stale files
rm -rf /etc/kubernetes/* 2>/dev/null || true
rm -f  /var/lib/kubelet/config.yaml /var/lib/kubelet/kubeadm-flags.env 2>/dev/null || true

echo "===== [00] Restarting system containerd (k3s killall may have disturbed it) ====="
systemctl restart containerd 2>/dev/null || true

echo "===== [00] Result ====="
echo "k3s binary: $(command -v k3s || echo 'removed')"
echo "remaining interfaces:"; ip -o link show | awk -F': ' '{print "  "$2}'
echo "[00] done."
