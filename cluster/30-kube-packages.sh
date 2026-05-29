#!/usr/bin/env bash
# 30 - Verify Kubernetes binaries & systemd units (v1.23.17, raw-binary install).
# kubeadm/kubelet/kubectl are already present in /usr/bin from a prior binary
# install, together with kubelet.service + the kubeadm drop-in. We validate and
# (re)download anything missing so the step is reproducible on a fresh box.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

K8S_VER="v1.23.17"
CRICTL_VER="v1.23.0"
CNI_VER="v1.2.0"
ARCH="amd64"

dl() { # dl <url> <dest>
  echo "  downloading $1"
  curl -fL --retry 3 -o "$2" "$1"
  chmod +x "$2" 2>/dev/null || true
}

echo "===== [30] Ensuring kube binaries ($K8S_VER) ====="
for b in kubeadm kubelet kubectl; do
  if command -v "$b" >/dev/null 2>&1 && "$b" version --output=short 2>/dev/null | grep -q "$K8S_VER" \
     || { [ "$b" = kubelet ] && kubelet --version 2>/dev/null | grep -q "${K8S_VER#v}"; }; then
    echo "  $b OK ($("$b" version --output=short 2>/dev/null || kubelet --version))"
  else
    dl "https://dl.k8s.io/release/${K8S_VER}/bin/linux/${ARCH}/${b}" "/usr/bin/${b}"
  fi
done

echo "===== [30] Ensuring crictl ($CRICTL_VER) ====="
if ! command -v crictl >/dev/null 2>&1; then
  tmp=$(mktemp -d)
  dl "https://github.com/kubernetes-sigs/cri-tools/releases/download/${CRICTL_VER}/crictl-${CRICTL_VER}-linux-${ARCH}.tar.gz" "$tmp/c.tgz"
  tar -C /usr/local/bin -xzf "$tmp/c.tgz"; rm -rf "$tmp"
fi
echo "  crictl: $(crictl --version)"

echo "===== [30] Ensuring base CNI plugins in /opt/cni/bin ====="
mkdir -p /opt/cni/bin
if [ ! -x /opt/cni/bin/loopback ] || [ ! -x /opt/cni/bin/host-local ]; then
  tmp=$(mktemp -d)
  dl "https://github.com/containernetworking/plugins/releases/download/${CNI_VER}/cni-plugins-linux-${ARCH}-${CNI_VER}.tgz" "$tmp/cni.tgz"
  tar -C /opt/cni/bin -xzf "$tmp/cni.tgz"; rm -rf "$tmp"
fi
echo "  cni plugins: $(ls /opt/cni/bin | tr '\n' ' ')"

echo "===== [30] kubelet systemd units ====="
# base unit
if [ ! -f /usr/lib/systemd/system/kubelet.service ]; then
cat >/usr/lib/systemd/system/kubelet.service <<'EOF'
[Unit]
Description=kubelet: The Kubernetes Node Agent
Documentation=https://kubernetes.io/docs/
Wants=network-online.target
After=network-online.target

[Service]
ExecStart=/usr/bin/kubelet
Restart=always
StartLimitInterval=0
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
fi
# kubeadm drop-in
mkdir -p /usr/lib/systemd/system/kubelet.service.d
if [ ! -f /usr/lib/systemd/system/kubelet.service.d/10-kubeadm.conf ]; then
cat >/usr/lib/systemd/system/kubelet.service.d/10-kubeadm.conf <<'EOF'
[Service]
Environment="KUBELET_KUBECONFIG_ARGS=--bootstrap-kubeconfig=/etc/kubernetes/bootstrap-kubelet.conf --kubeconfig=/etc/kubernetes/kubelet.conf"
Environment="KUBELET_CONFIG_ARGS=--config=/var/lib/kubelet/config.yaml"
EnvironmentFile=-/var/lib/kubelet/kubeadm-flags.env
EnvironmentFile=-/etc/sysconfig/kubelet
ExecStart=
ExecStart=/usr/bin/kubelet $KUBELET_KUBECONFIG_ARGS $KUBELET_CONFIG_ARGS $KUBELET_KUBEADM_ARGS $KUBELET_EXTRA_ARGS
EOF
fi
# extra args (systemd cgroup driver, tolerate swap)
mkdir -p /etc/systemd/system/kubelet.service.d
cat >/etc/systemd/system/kubelet.service.d/20-extra-args.conf <<'EOF'
[Service]
Environment="KUBELET_EXTRA_ARGS=--fail-swap-on=false --cgroup-driver=systemd"
EOF

systemctl daemon-reload
systemctl enable kubelet >/dev/null 2>&1 || true
echo "  kubelet enabled (will be started by kubeadm init)"
echo "[30] done."
