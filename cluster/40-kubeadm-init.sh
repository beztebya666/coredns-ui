#!/usr/bin/env bash
# 40 - kubeadm init (single-node control plane), set up kubeconfig, untaint.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

ADVERTISE_IP="${ADVERTISE_IP:-192.168.1.25}"
POD_CIDR="10.244.0.0/16"
SVC_CIDR="10.96.0.0/12"
K8S_VER="v1.23.17"
LOGIN_USER="${SUDO_USER:-bez}"
HOME_DIR="$(getent passwd "$LOGIN_USER" | cut -d: -f6)"

echo "===== [40] kubeadm reset (clear any partial state) ====="
kubeadm reset -f --cri-socket=unix:///run/containerd/containerd.sock || true
rm -rf /etc/kubernetes/* /var/lib/etcd 2>/dev/null || true
# clean iptables left by any previous kube-proxy/flannel
iptables -F 2>/dev/null || true; iptables -t nat -F 2>/dev/null || true
iptables -t mangle -F 2>/dev/null || true; iptables -X 2>/dev/null || true

echo "===== [40] Writing kubeadm config ====="
cat >/etc/kubernetes/kubeadm-config.yaml <<EOF
apiVersion: kubeadm.k8s.io/v1beta3
kind: InitConfiguration
localAPIEndpoint:
  advertiseAddress: ${ADVERTISE_IP}
  bindPort: 6443
nodeRegistration:
  criSocket: unix:///run/containerd/containerd.sock
  kubeletExtraArgs:
    fail-swap-on: "false"
---
apiVersion: kubeadm.k8s.io/v1beta3
kind: ClusterConfiguration
kubernetesVersion: ${K8S_VER}
# registry.k8s.io / k8s.gcr.io serve image blobs via a CDN (AWS CloudFront) that
# is unreachable from this network (large reads time out). Aliyun mirror works.
imageRepository: registry.aliyuncs.com/google_containers
networking:
  podSubnet: ${POD_CIDR}
  serviceSubnet: ${SVC_CIDR}
apiServer:
  certSANs:
    - ${ADVERTISE_IP}
    - 192.168.1.31
    - 127.0.0.1
    - k8s-worker
---
apiVersion: kubelet.config.k8s.io/v1beta1
kind: KubeletConfiguration
cgroupDriver: systemd
failSwapOn: false
EOF

echo "===== [40] Pre-pulling control-plane images ====="
kubeadm config images pull --config /etc/kubernetes/kubeadm-config.yaml || true

echo "===== [40] kubeadm init ====="
kubeadm init --config /etc/kubernetes/kubeadm-config.yaml --upload-certs

echo "===== [40] Setting up kubeconfig for ${LOGIN_USER} and root ====="
mkdir -p "${HOME_DIR}/.kube"
cp -f /etc/kubernetes/admin.conf "${HOME_DIR}/.kube/config"
chown -R "${LOGIN_USER}:$(id -gn "${LOGIN_USER}")" "${HOME_DIR}/.kube"
mkdir -p /root/.kube && cp -f /etc/kubernetes/admin.conf /root/.kube/config
export KUBECONFIG=/etc/kubernetes/admin.conf

echo "===== [40] Untainting control-plane node (single-node cluster) ====="
kubectl taint nodes --all node-role.kubernetes.io/control-plane- 2>/dev/null || true
kubectl taint nodes --all node-role.kubernetes.io/master- 2>/dev/null || true

echo "===== [40] Node status (NotReady until CNI is installed) ====="
kubectl get nodes -o wide
echo "[40] done."
