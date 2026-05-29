#!/usr/bin/env bash
# 20 - Configure containerd as the CRI runtime for kubeadm.
# The docker-ce package shipped containerd with `disabled_plugins=["cri"]`.
# We regenerate a full default config with CRI enabled, systemd cgroups,
# and pause:3.6 (the sandbox image kubeadm v1.23 expects).
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

# registry.k8s.io blobs are unreachable here (CDN times out); use Aliyun mirror.
PAUSE_IMAGE="registry.aliyuncs.com/google_containers/pause:3.6"

echo "===== [20] Writing /etc/containerd/config.toml ====="
mkdir -p /etc/containerd
containerd config default >/etc/containerd/config.toml
# enable systemd cgroup driver (must match kubelet cgroupDriver=systemd)
sed -ri 's/(\bSystemdCgroup\s*=\s*)false/\1true/' /etc/containerd/config.toml
# pin sandbox image to what kubeadm 1.23 uses
sed -ri "s#sandbox_image = \".*\"#sandbox_image = \"${PAUSE_IMAGE}\"#" /etc/containerd/config.toml

echo "  SystemdCgroup -> $(grep -E 'SystemdCgroup' /etc/containerd/config.toml | head -1 | tr -s ' ')"
echo "  sandbox_image -> $(grep -E 'sandbox_image' /etc/containerd/config.toml | head -1 | tr -s ' ')"
echo "  cri plugin disabled? -> $(grep -E 'disabled_plugins' /etc/containerd/config.toml || echo 'no (good)')"

echo "===== [20] Restarting & enabling containerd ====="
systemctl daemon-reload
systemctl enable --now containerd
systemctl restart containerd

echo "===== [20] Pointing crictl at containerd ====="
cat >/etc/crictl.yaml <<'EOF'
runtime-endpoint: unix:///run/containerd/containerd.sock
image-endpoint: unix:///run/containerd/containerd.sock
timeout: 10
debug: false
EOF

echo "===== [20] Verifying CRI is up ====="
sleep 2
crictl version || { echo "CRI not responding"; exit 1; }
echo "[20] done."
