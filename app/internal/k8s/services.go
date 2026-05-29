package k8s

import (
	"fmt"
	"sort"
	"strings"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// Namespaces returns all namespace names, sorted.
func (c *Client) Namespaces() ([]string, error) {
	cx, cancel := ctx()
	defer cancel()
	nl, err := c.cs.CoreV1().Namespaces().List(cx, metav1.ListOptions{})
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(nl.Items))
	for _, n := range nl.Items {
		out = append(out, n.Name)
	}
	sort.Strings(out)
	return out, nil
}

// ServiceInfo is a service entry for the discovery explorer.
type ServiceInfo struct {
	Name      string `json:"name"`
	Namespace string `json:"namespace"`
	Type      string `json:"type"`
	ClusterIP string `json:"clusterIP"`
	Ports     string `json:"ports"`
	FQDN      string `json:"fqdn"`
	Endpoints int    `json:"endpoints"`
}

func toServiceInfo(s *corev1.Service) ServiceInfo {
	ports := make([]string, 0, len(s.Spec.Ports))
	for _, p := range s.Spec.Ports {
		ports = append(ports, fmt.Sprintf("%d/%s", p.Port, p.Protocol))
	}
	cip := s.Spec.ClusterIP
	if cip == "" {
		cip = "None"
	}
	return ServiceInfo{
		Name:      s.Name,
		Namespace: s.Namespace,
		Type:      string(s.Spec.Type),
		ClusterIP: cip,
		Ports:     strings.Join(ports, " "),
		FQDN:      fmt.Sprintf("%s.%s.svc.cluster.local", s.Name, s.Namespace),
	}
}

// EndpointRef identifies what a pod IP belongs to.
type EndpointRef struct {
	Namespace string `json:"namespace"`
	Pod       string `json:"pod"`
	Service   string `json:"service"`
}

// IPIndex builds an IP -> {namespace, pod, service} map. Primary source is the
// pod list (every pod IP, even ones not behind a Service); Endpoints add the
// owning Service name. Both capped for scale.
func (c *Client) IPIndex() (map[string]EndpointRef, error) {
	cx, cancel := ctx()
	defer cancel()
	m := make(map[string]EndpointRef, 2048)
	if pl, err := c.cs.CoreV1().Pods("").List(cx, metav1.ListOptions{Limit: 8000}); err == nil {
		for i := range pl.Items {
			p := &pl.Items[i]
			if p.Status.PodIP != "" {
				m[p.Status.PodIP] = EndpointRef{Namespace: p.Namespace, Pod: p.Name}
			}
		}
	}
	if el, err := c.cs.CoreV1().Endpoints("").List(cx, metav1.ListOptions{Limit: 8000}); err == nil {
		for i := range el.Items {
			e := &el.Items[i]
			for _, ss := range e.Subsets {
				addrs := append([]corev1.EndpointAddress{}, ss.Addresses...)
				addrs = append(addrs, ss.NotReadyAddresses...)
				for _, addr := range addrs {
					r := m[addr.IP]
					r.Service = e.Name
					if r.Namespace == "" {
						r.Namespace = e.Namespace
					}
					if r.Pod == "" && addr.TargetRef != nil && addr.TargetRef.Kind == "Pod" {
						r.Pod = addr.TargetRef.Name
					}
					m[addr.IP] = r
				}
			}
		}
	}
	return m, nil
}

// EndpointIndex builds an IP -> {namespace, pod, service} map from Endpoints
// (covers every pod that backs a Service). Capped for scale.
func (c *Client) EndpointIndex() (map[string]EndpointRef, error) {
	cx, cancel := ctx()
	defer cancel()
	el, err := c.cs.CoreV1().Endpoints("").List(cx, metav1.ListOptions{Limit: 8000})
	if err != nil {
		return nil, err
	}
	m := make(map[string]EndpointRef, 1024)
	for i := range el.Items {
		e := &el.Items[i]
		for _, ss := range e.Subsets {
			for _, addr := range ss.Addresses {
				ref := EndpointRef{Namespace: e.Namespace, Service: e.Name}
				if addr.TargetRef != nil && addr.TargetRef.Kind == "Pod" {
					ref.Pod = addr.TargetRef.Name
				}
				m[addr.IP] = ref
			}
			for _, addr := range ss.NotReadyAddresses {
				if _, ok := m[addr.IP]; ok {
					continue
				}
				ref := EndpointRef{Namespace: e.Namespace, Service: e.Name}
				if addr.TargetRef != nil && addr.TargetRef.Kind == "Pod" {
					ref.Pod = addr.TargetRef.Name
				}
				m[addr.IP] = ref
			}
		}
	}
	return m, nil
}

// NsStat is a per-namespace service breakdown.
type NsStat struct {
	Namespace string         `json:"namespace"`
	Services  int            `json:"services"`
	ByType    map[string]int `json:"byType"`
}

// NamespaceStats groups Services per namespace by type. Scans up to cap services.
func (c *Client) NamespaceStats(cap int) ([]NsStat, int, bool, error) {
	cx, cancel := ctx()
	defer cancel()
	if cap <= 0 || cap > 10000 {
		cap = 5000
	}
	sl, err := c.cs.CoreV1().Services("").List(cx, metav1.ListOptions{Limit: int64(cap)})
	if err != nil {
		return nil, 0, false, err
	}
	m := map[string]*NsStat{}
	for i := range sl.Items {
		s := &sl.Items[i]
		st, ok := m[s.Namespace]
		if !ok {
			st = &NsStat{Namespace: s.Namespace, ByType: map[string]int{}}
			m[s.Namespace] = st
		}
		st.Services++
		t := string(s.Spec.Type)
		if t == "" {
			t = "ClusterIP"
		}
		if s.Spec.ClusterIP == "None" {
			t = "Headless"
		}
		st.ByType[t]++
	}
	out := make([]NsStat, 0, len(m))
	for _, v := range m {
		out = append(out, *v)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Services > out[j].Services })
	return out, len(sl.Items), sl.Continue != "", nil
}

// SearchServices does a live, substring search over Services, optionally scoped
// to a namespace. Returns matched items (capped at limit), the total service
// count in scope (cheaply), how many were scanned, and whether results were
// truncated. Safe to call against very large clusters.
func (c *Client) SearchServices(q, ns string, limit int) (items []ServiceInfo, total, scanned int, truncated bool, err error) {
	cx, cancel := ctx()
	defer cancel()
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	q = strings.ToLower(strings.TrimSpace(q))
	api := c.cs.CoreV1().Services(ns) // ns == "" → all namespaces

	if tl, e := api.List(cx, metav1.ListOptions{Limit: 1}); e == nil {
		total = listCount(len(tl.Items), tl.RemainingItemCount)
	}

	sl, e := api.List(cx, metav1.ListOptions{Limit: 3000})
	if e != nil {
		return nil, total, 0, false, e
	}
	scanned = len(sl.Items)
	for i := range sl.Items {
		s := &sl.Items[i]
		if q != "" && !strings.Contains(strings.ToLower(s.Name), q) && !strings.Contains(strings.ToLower(s.Namespace), q) {
			continue
		}
		items = append(items, toServiceInfo(s))
		if len(items) >= limit {
			truncated = true
			break
		}
	}
	if sl.Continue != "" {
		truncated = true
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].Namespace != items[j].Namespace {
			return items[i].Namespace < items[j].Namespace
		}
		return items[i].Name < items[j].Name
	})
	return items, total, scanned, truncated, nil
}
