package api

import (
	"net/http"
	"os"
	"strings"

	"coredns-ui/internal/corefile"
)

func hostResolvPath() string {
	if v := strings.TrimSpace(os.Getenv("HOST_RESOLV_PATH")); v != "" {
		return v
	}
	return "/host/etc/resolv.conf"
}

// resolver returns the full DNS resolver picture: CoreDNS config, kube-dns,
// the pod resolver (ndots/search) and the underlying Linux host resolv.conf.
func (s *Server) resolver(w http.ResponseWriter, r *http.Request) {
	cf, _, _ := s.KC.GetCorefile()
	blocks := corefile.Parse(cf)

	// upstreams from the forward/proxy plugin
	upstreams := []string{}
	clusterDomains := []string{}
	cacheTTL := ""
	for _, b := range blocks {
		for _, p := range b.Plugins {
			switch p.Name {
			case "forward", "proxy":
				f := strings.Fields(p.Args)
				if len(f) > 1 {
					upstreams = append(upstreams, f[1:]...)
				}
			case "kubernetes":
				clusterDomains = append(clusterDomains, strings.Fields(p.Args)...)
			case "cache":
				cacheTTL = p.Args
			}
		}
	}

	kubeDNS := s.KC.KubeDNSIP()

	// host resolv.conf (mounted read-only from the node)
	hostResolv := ""
	hostNameservers := []string{}
	hostSearch := []string{}
	if b, err := os.ReadFile(hostResolvPath()); err == nil {
		hostResolv = string(b)
		for _, ln := range strings.Split(hostResolv, "\n") {
			f := strings.Fields(ln)
			if len(f) >= 2 && f[0] == "nameserver" {
				hostNameservers = append(hostNameservers, f[1])
			}
			if len(f) >= 2 && f[0] == "search" {
				hostSearch = append(hostSearch, f[1:]...)
			}
		}
	}

	cd := "cluster.local"
	for _, d := range clusterDomains {
		if strings.Contains(d, "cluster.local") {
			cd = d
			break
		}
	}

	writeJSON(w, 200, map[string]interface{}{
		"coredns": map[string]interface{}{
			"clusterDomain": cd,
			"upstreams":     upstreams,
			"cacheTTL":      cacheTTL,
			"corefile":      cf,
		},
		"kubeDNS": map[string]interface{}{
			"clusterIP": kubeDNS,
			"service":   "kube-dns.kube-system.svc.cluster.local",
		},
		"pod": map[string]interface{}{
			"nameservers": []string{kubeDNS},
			"ndots":       5,
			"searchExample": []string{
				"<namespace>.svc." + cd, "svc." + cd, cd,
			},
			"note": "kubelet injects these into every pod's /etc/resolv.conf (dnsPolicy: ClusterFirst).",
		},
		"host": map[string]interface{}{
			"path":        hostResolvPath(),
			"available":   hostResolv != "",
			"nameservers": hostNameservers,
			"search":      hostSearch,
			"raw":         hostResolv,
		},
	})
}
