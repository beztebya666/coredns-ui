#!/usr/bin/env bash
# 10 - OS prerequisites for kubeadm (RHEL 7.9 / kernel 3.10).
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

echo "===== [10] Disabling swap ====="
swapoff -a || true
# comment any active swap entries in fstab (already 0 here, kept for idempotency)
sed -ri 's@^([^#].*\sswap\s)@#\1@' /etc/fstab || true
echo "swap now: $(free -m | awk '/Swap/{print $2" MB"}')"

echo "===== [10] Loading kernel modules (overlay, br_netfilter) ====="
cat >/etc/modules-load.d/k8s.conf <<'EOF'
overlay
br_netfilter
EOF
modprobe overlay || true
modprobe br_netfilter || true

echo "===== [10] sysctl for kubernetes networking ====="
cat >/etc/sysctl.d/k8s.conf <<'EOF'
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sysctl --system >/dev/null
echo "  ip_forward=$(sysctl -n net.ipv4.ip_forward)  bridge-nf-call-iptables=$(sysctl -n net.bridge.bridge-nf-call-iptables)"

echo "===== [10] Firewall / SELinux ====="
systemctl disable --now firewalld 2>/dev/null || true
if command -v setenforce >/dev/null 2>&1; then
  setenforce 0 2>/dev/null || true
  sed -ri 's/^SELINUX=.*/SELINUX=permissive/' /etc/selinux/config 2>/dev/null || true
fi
echo "  firewalld: $(systemctl is-active firewalld 2>/dev/null || echo inactive)"
echo "  selinux:  $(getenforce 2>/dev/null || echo disabled)"

echo "[10] done."
