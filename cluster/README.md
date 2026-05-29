# cluster/ — kubeadm provisioning for the coredns-ui lab node

Single-node Kubernetes control plane on the VM `k8s-worker` (RHEL 7.9, kernel 3.10).
Built with kubeadm so every component exists as a real pod/process:
**etcd, kube-apiserver, kube-controller-manager, kube-scheduler, kubelet, kube-proxy, Calico**.

## Pinned versions (chosen for RHEL 7 / kernel 3.10)
| Component   | Version    | Why |
|-------------|------------|-----|
| Kubernetes  | v1.23.17   | last line that runs comfortably on kernel 3.10; binaries already present |
| containerd  | 1.6.33     | from docker-ce; CRI re-enabled, systemd cgroups, pause:3.6 |
| Calico      | v3.25.2    | supports k8s 1.23 + iptables dataplane on kernel 3.10 |
| Pod CIDR    | 10.244.0.0/16 | avoids host LAN 192.168.1.0/24 and virbr0 192.168.122.0/24 |
| Service CIDR| 10.96.0.0/12  | kubeadm default |
| Image mirror| registry.aliyuncs.com/google_containers | see note below |

## ⚠️ Image registry note
`registry.k8s.io` and `k8s.gcr.io` serve image **blobs** through AWS CloudFront,
which is unreachable from this network (TLS handshake succeeds, large layer reads
time out). `dl.k8s.io` (binaries) works fine; only the container-image CDN is blocked.
We therefore pull control-plane images from the **Aliyun mirror**
(`registry.aliyuncs.com/google_containers`) via kubeadm `imageRepository`, and set
containerd `sandbox_image` to the same mirror's `pause:3.6`. Calico images come from
`docker.io/calico/*` (Docker Hub is reachable).

## Run order (on the VM, as a sudo-capable user)
```bash
sudo bash 00-remove-k3s.sh     # wipe k3s + old kubeadm/CNI leftovers
sudo bash 10-os-prereqs.sh     # swap off, modules, sysctl, firewall/selinux
sudo bash 20-containerd.sh     # containerd CRI + systemd cgroups + crictl
sudo bash 30-kube-packages.sh  # verify/ensure kube binaries + kubelet units
sudo bash 40-kubeadm-init.sh   # kubeadm init + kubeconfig + untaint
sudo bash 50-calico.sh         # Calico CNI (pod CIDR 10.244.0.0/16, NIC ens33)
sudo bash 60-verify.sh         # node Ready + component checklist
```

## ⚠️ Known caveat: DHCP IP
The node IP (currently `192.168.1.25`) is **DHCP/dynamic**. kubeadm bakes the IP
into the API-server certs; if DHCP reassigns a different address the control plane
breaks. Set a **DHCP reservation** or a static IP for `ens33` before relying on this
cluster long-term. Certs include SANs for both `192.168.1.25` and the old `192.168.1.31`.
