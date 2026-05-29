// Package k8s wraps the bits of client-go that coredns-ui needs: reading and
// updating the CoreDNS ConfigMap, listing CoreDNS pods, scaling/restarting the
// deployment, reading logs and events, and a cluster-wide inventory.
package k8s

import (
	"context"
	"fmt"
	"io"
	"sort"
	"time"

	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/rest"
	"k8s.io/client-go/tools/clientcmd"
)

const (
	DNSNamespace  = "kube-system"
	DNSDeployment = "coredns"
	DNSConfigMap  = "coredns"
	DNSSelector   = "k8s-app=kube-dns"
	HistoryCM     = "coredns-ui-history"
)

// Client is the coredns-ui Kubernetes client.
type Client struct {
	cs        *kubernetes.Clientset
	uiNS      string
}

// New builds a client from in-cluster config, falling back to KUBECONFIG.
func New(uiNamespace string) (*Client, error) {
	cfg, err := rest.InClusterConfig()
	if err != nil {
		cfg, err = clientcmd.BuildConfigFromFlags("", clientcmd.RecommendedHomeFile)
		if err != nil {
			return nil, fmt.Errorf("no in-cluster or kubeconfig config: %w", err)
		}
	}
	cfg.QPS = 50
	cfg.Burst = 100
	cs, err := kubernetes.NewForConfig(cfg)
	if err != nil {
		return nil, err
	}
	return &Client{cs: cs, uiNS: uiNamespace}, nil
}

func ctx() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), 15*time.Second)
}

// PodInfo summarises a CoreDNS pod.
type PodInfo struct {
	Name      string `json:"name"`
	Namespace string `json:"namespace"`
	Node      string `json:"node"`
	IP        string `json:"ip"`
	Phase     string `json:"phase"`
	Ready     bool   `json:"ready"`
	Restarts  int32  `json:"restarts"`
	Image     string `json:"image"`
	AgeSec    int64  `json:"ageSec"`
	StartTime string `json:"startTime"`
}

// DNSPods lists the CoreDNS pods.
func (c *Client) DNSPods() ([]PodInfo, error) {
	cx, cancel := ctx()
	defer cancel()
	pl, err := c.cs.CoreV1().Pods(DNSNamespace).List(cx, metav1.ListOptions{LabelSelector: DNSSelector})
	if err != nil {
		return nil, err
	}
	var out []PodInfo
	for _, p := range pl.Items {
		pi := PodInfo{
			Name: p.Name, Namespace: p.Namespace, Node: p.Spec.NodeName,
			IP: p.Status.PodIP, Phase: string(p.Status.Phase),
		}
		if len(p.Spec.Containers) > 0 {
			pi.Image = p.Spec.Containers[0].Image
		}
		for _, cs := range p.Status.ContainerStatuses {
			pi.Restarts += cs.RestartCount
			if cs.Ready {
				pi.Ready = true
			}
		}
		for _, cnd := range p.Status.Conditions {
			if cnd.Type == corev1.PodReady {
				pi.Ready = cnd.Status == corev1.ConditionTrue
			}
		}
		if p.Status.StartTime != nil {
			pi.AgeSec = int64(time.Since(p.Status.StartTime.Time).Seconds())
			pi.StartTime = p.Status.StartTime.Format(time.RFC3339)
		}
		out = append(out, pi)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

// podInfoFrom builds a PodInfo from a core pod object.
func podInfoFrom(p corev1.Pod) PodInfo {
	pi := PodInfo{
		Name: p.Name, Namespace: p.Namespace, Node: p.Spec.NodeName,
		IP: p.Status.PodIP, Phase: string(p.Status.Phase),
	}
	if len(p.Spec.Containers) > 0 {
		pi.Image = p.Spec.Containers[0].Image
	}
	for _, cs := range p.Status.ContainerStatuses {
		pi.Restarts += cs.RestartCount
	}
	for _, cnd := range p.Status.Conditions {
		if cnd.Type == corev1.PodReady {
			pi.Ready = cnd.Status == corev1.ConditionTrue
		}
	}
	if p.Status.StartTime != nil {
		pi.AgeSec = int64(time.Since(p.Status.StartTime.Time).Seconds())
		pi.StartTime = p.Status.StartTime.Format(time.RFC3339)
	}
	return pi
}

// NodeLocalInfo describes the NodeLocal DNSCache DaemonSet (if installed).
type NodeLocalInfo struct {
	Present   bool      `json:"present"`
	Name      string    `json:"name"`
	Desired   int32     `json:"desired"`
	Ready     int32     `json:"ready"`
	Available int32     `json:"available"`
	Image     string    `json:"image"`
	Nodes     int       `json:"nodes"` // total cluster nodes (coverage denominator)
	Pods      []PodInfo `json:"pods"`
}

// NodeLocalDNS detects a NodeLocal DNSCache DaemonSet in kube-system (by common
// name or the k8s-app=node-local-dns label) and reports its rollout + per-node
// coverage. Returns Present=false when none is installed.
func (c *Client) NodeLocalDNS() (NodeLocalInfo, error) {
	cx, cancel := ctx()
	defer cancel()
	var info NodeLocalInfo
	if nl, err := c.cs.CoreV1().Nodes().List(cx, metav1.ListOptions{}); err == nil {
		info.Nodes = len(nl.Items)
	}
	ds := c.cs.AppsV1().DaemonSets(DNSNamespace)
	var found *appsv1.DaemonSet
	for _, name := range []string{"node-local-dns", "nodelocaldns"} {
		if d, err := ds.Get(cx, name, metav1.GetOptions{}); err == nil {
			found = d
			break
		}
	}
	if found == nil {
		if dl, err := ds.List(cx, metav1.ListOptions{LabelSelector: "k8s-app=node-local-dns"}); err == nil && len(dl.Items) > 0 {
			found = &dl.Items[0]
		}
	}
	if found == nil {
		return info, nil
	}
	info.Present = true
	info.Name = found.Name
	info.Desired = found.Status.DesiredNumberScheduled
	info.Ready = found.Status.NumberReady
	info.Available = found.Status.NumberAvailable
	if len(found.Spec.Template.Spec.Containers) > 0 {
		info.Image = found.Spec.Template.Spec.Containers[0].Image
	}
	if found.Spec.Selector != nil {
		if pl, err := c.cs.CoreV1().Pods(DNSNamespace).List(cx, metav1.ListOptions{
			LabelSelector: metav1.FormatLabelSelector(found.Spec.Selector),
		}); err == nil {
			for _, p := range pl.Items {
				info.Pods = append(info.Pods, podInfoFrom(p))
			}
			sort.Slice(info.Pods, func(i, j int) bool { return info.Pods[i].Node < info.Pods[j].Node })
		}
	}
	return info, nil
}

// DeploymentState returns desired/ready replicas of CoreDNS.
func (c *Client) DeploymentState() (desired, ready, available int32, err error) {
	cx, cancel := ctx()
	defer cancel()
	d, err := c.cs.AppsV1().Deployments(DNSNamespace).Get(cx, DNSDeployment, metav1.GetOptions{})
	if err != nil {
		return 0, 0, 0, err
	}
	if d.Spec.Replicas != nil {
		desired = *d.Spec.Replicas
	}
	return desired, d.Status.ReadyReplicas, d.Status.AvailableReplicas, nil
}

// KubeDNSIP returns the ClusterIP of the kube-dns Service.
func (c *Client) KubeDNSIP() string {
	cx, cancel := ctx()
	defer cancel()
	s, err := c.cs.CoreV1().Services(DNSNamespace).Get(cx, "kube-dns", metav1.GetOptions{})
	if err != nil {
		return ""
	}
	return s.Spec.ClusterIP
}

// GetCorefile returns the Corefile content and the ConfigMap resourceVersion.
func (c *Client) GetCorefile() (string, string, error) {
	cx, cancel := ctx()
	defer cancel()
	cm, err := c.cs.CoreV1().ConfigMaps(DNSNamespace).Get(cx, DNSConfigMap, metav1.GetOptions{})
	if err != nil {
		return "", "", err
	}
	return cm.Data["Corefile"], cm.ResourceVersion, nil
}

// SetCorefile writes a new Corefile into the ConfigMap.
func (c *Client) SetCorefile(content string) error {
	cx, cancel := ctx()
	defer cancel()
	cm, err := c.cs.CoreV1().ConfigMaps(DNSNamespace).Get(cx, DNSConfigMap, metav1.GetOptions{})
	if err != nil {
		return err
	}
	if cm.Data == nil {
		cm.Data = map[string]string{}
	}
	cm.Data["Corefile"] = content
	_, err = c.cs.CoreV1().ConfigMaps(DNSNamespace).Update(cx, cm, metav1.UpdateOptions{})
	return err
}

// Scale sets CoreDNS replicas.
func (c *Client) Scale(replicas int32) error {
	cx, cancel := ctx()
	defer cancel()
	patch := []byte(fmt.Sprintf(`{"spec":{"replicas":%d}}`, replicas))
	_, err := c.cs.AppsV1().Deployments(DNSNamespace).Patch(cx, DNSDeployment, types.StrategicMergePatchType, patch, metav1.PatchOptions{})
	return err
}

// Restart triggers a rollout restart of CoreDNS.
func (c *Client) Restart() error {
	cx, cancel := ctx()
	defer cancel()
	now := time.Now().Format(time.RFC3339)
	patch := []byte(fmt.Sprintf(`{"spec":{"template":{"metadata":{"annotations":{"coredns-ui/restartedAt":%q}}}}}`, now))
	_, err := c.cs.AppsV1().Deployments(DNSNamespace).Patch(cx, DNSDeployment, types.StrategicMergePatchType, patch, metav1.PatchOptions{})
	return err
}

// StreamPodLogs follows a CoreDNS pod's logs from ~now (for the log-plugin tracer).
func (c *Client) StreamPodLogs(ctx context.Context, pod string) (io.ReadCloser, error) {
	sec := int64(1)
	req := c.cs.CoreV1().Pods(DNSNamespace).GetLogs(pod, &corev1.PodLogOptions{
		Follow: true, SinceSeconds: &sec,
	})
	return req.Stream(ctx)
}

// Logs returns the last tailLines log lines of a CoreDNS pod.
func (c *Client) Logs(pod string, tailLines int64) (string, error) {
	cx, cancel := ctx()
	defer cancel()
	req := c.cs.CoreV1().Pods(DNSNamespace).GetLogs(pod, &corev1.PodLogOptions{TailLines: &tailLines})
	b, err := req.DoRaw(cx)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

// Event is a simplified Kubernetes event.
type Event struct {
	Type      string `json:"type"`
	Reason    string `json:"reason"`
	Object    string `json:"object"`
	Message   string `json:"message"`
	Count     int32  `json:"count"`
	Component string `json:"component"`
	AgeSec    int64  `json:"ageSec"`
	LastSeen  string `json:"lastSeen"`
}

// Events returns recent events in kube-system (CoreDNS / coredns-ui relevant).
func (c *Client) Events() ([]Event, error) {
	cx, cancel := ctx()
	defer cancel()
	el, err := c.cs.CoreV1().Events(DNSNamespace).List(cx, metav1.ListOptions{Limit: 200})
	if err != nil {
		return nil, err
	}
	var out []Event
	for _, e := range el.Items {
		ts := e.LastTimestamp.Time
		if ts.IsZero() {
			ts = e.EventTime.Time
		}
		out = append(out, Event{
			Type: e.Type, Reason: e.Reason,
			Object:    fmt.Sprintf("%s/%s", e.InvolvedObject.Kind, e.InvolvedObject.Name),
			Message:   e.Message, Count: e.Count,
			Component: e.Source.Component,
			AgeSec:    int64(time.Since(ts).Seconds()),
			LastSeen:  ts.Format(time.RFC3339),
		})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].AgeSec < out[j].AgeSec })
	return out, nil
}

// ClusterInfo is a high-level inventory used for scale/observability context.
type ClusterInfo struct {
	K8sVersion    string `json:"k8sVersion"`
	Nodes         int    `json:"nodes"`
	NodesReady    int    `json:"nodesReady"`
	Namespaces    int    `json:"namespaces"`
	Services      int    `json:"services"`
	Endpoints     int    `json:"endpoints"`
	Pods          int    `json:"pods"`
	PodsRunning   int    `json:"podsRunning"`
}

// listCount derives a total from a Limit:1 list using the API server's
// RemainingItemCount pagination hint — cheap even at 100k+ objects.
func listCount(items int, remaining *int64) int {
	if remaining != nil {
		return items + int(*remaining)
	}
	return items
}

// Cluster returns a cluster-wide inventory using cheap paginated counts.
func (c *Client) Cluster() (ClusterInfo, error) {
	cx, cancel := ctx()
	defer cancel()
	var ci ClusterInfo
	if v, err := c.cs.Discovery().ServerVersion(); err == nil {
		ci.K8sVersion = v.GitVersion
	}
	if nl, err := c.cs.CoreV1().Nodes().List(cx, metav1.ListOptions{}); err == nil {
		ci.Nodes = len(nl.Items)
		for _, n := range nl.Items {
			for _, cnd := range n.Status.Conditions {
				if cnd.Type == corev1.NodeReady && cnd.Status == corev1.ConditionTrue {
					ci.NodesReady++
				}
			}
		}
	}
	if ns, err := c.cs.CoreV1().Namespaces().List(cx, metav1.ListOptions{}); err == nil {
		ci.Namespaces = len(ns.Items)
	}
	if sl, err := c.cs.CoreV1().Services(metav1.NamespaceAll).List(cx, metav1.ListOptions{Limit: 1}); err == nil {
		ci.Services = listCount(len(sl.Items), sl.RemainingItemCount)
	}
	if el, err := c.cs.CoreV1().Endpoints(metav1.NamespaceAll).List(cx, metav1.ListOptions{Limit: 1}); err == nil {
		ci.Endpoints = listCount(len(el.Items), el.RemainingItemCount)
	}
	if pl, err := c.cs.CoreV1().Pods(metav1.NamespaceAll).List(cx, metav1.ListOptions{Limit: 1}); err == nil {
		ci.Pods = listCount(len(pl.Items), pl.RemainingItemCount)
	}
	if pr, err := c.cs.CoreV1().Pods(metav1.NamespaceAll).List(cx, metav1.ListOptions{Limit: 1, FieldSelector: "status.phase=Running"}); err == nil {
		ci.PodsRunning = listCount(len(pr.Items), pr.RemainingItemCount)
	}
	return ci, nil
}

// --- Corefile version history, persisted in a ConfigMap ---

// HistoryEntry is one saved Corefile revision.
type HistoryEntry struct {
	ID      string `json:"id"`
	TS      string `json:"ts"`
	Author  string `json:"author"`
	Size    int    `json:"size"`
	Note    string `json:"note"`
	Content string `json:"content,omitempty"`
}

// SaveHistory appends a Corefile revision to the history ConfigMap (keeps last 20).
func (c *Client) SaveHistory(content, author, note string) error {
	cx, cancel := ctx()
	defer cancel()
	cmAPI := c.cs.CoreV1().ConfigMaps(c.uiNS)
	cm, err := cmAPI.Get(cx, HistoryCM, metav1.GetOptions{})
	if err != nil {
		cm = &corev1.ConfigMap{
			ObjectMeta: metav1.ObjectMeta{Name: HistoryCM, Namespace: c.uiNS},
			Data:       map[string]string{},
		}
		cm, err = cmAPI.Create(cx, cm, metav1.CreateOptions{})
		if err != nil {
			return err
		}
	}
	if cm.Data == nil {
		cm.Data = map[string]string{}
	}
	id := time.Now().UTC().Format("20060102T150405Z")
	meta := fmt.Sprintf("%s|%s|%d|%s", time.Now().UTC().Format(time.RFC3339), author, len(content), note)
	cm.Data["rev-"+id+".meta"] = meta
	cm.Data["rev-"+id+".corefile"] = content
	pruneHistory(cm.Data, 20)
	_, err = cmAPI.Update(cx, cm, metav1.UpdateOptions{})
	return err
}

func pruneHistory(data map[string]string, keep int) {
	var ids []string
	for k := range data {
		if len(k) > 4 && k[:4] == "rev-" && hasSuffix(k, ".meta") {
			ids = append(ids, k[4:len(k)-len(".meta")])
		}
	}
	sort.Strings(ids)
	for len(ids) > keep {
		old := ids[0]
		delete(data, "rev-"+old+".meta")
		delete(data, "rev-"+old+".corefile")
		ids = ids[1:]
	}
}

func hasSuffix(s, suf string) bool {
	return len(s) >= len(suf) && s[len(s)-len(suf):] == suf
}

// History lists saved revisions (newest first), without content.
func (c *Client) History() ([]HistoryEntry, error) {
	cx, cancel := ctx()
	defer cancel()
	cm, err := c.cs.CoreV1().ConfigMaps(c.uiNS).Get(cx, HistoryCM, metav1.GetOptions{})
	if err != nil {
		return []HistoryEntry{}, nil
	}
	var out []HistoryEntry
	for k, v := range cm.Data {
		if !hasSuffix(k, ".meta") {
			continue
		}
		id := k[4 : len(k)-len(".meta")]
		e := HistoryEntry{ID: id}
		parseMeta(v, &e)
		out = append(out, e)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID > out[j].ID })
	return out, nil
}

// HistoryContent returns the Corefile content of a revision.
func (c *Client) HistoryContent(id string) (string, error) {
	cx, cancel := ctx()
	defer cancel()
	cm, err := c.cs.CoreV1().ConfigMaps(c.uiNS).Get(cx, HistoryCM, metav1.GetOptions{})
	if err != nil {
		return "", err
	}
	v, ok := cm.Data["rev-"+id+".corefile"]
	if !ok {
		return "", fmt.Errorf("revision %s not found", id)
	}
	return v, nil
}

func parseMeta(s string, e *HistoryEntry) {
	parts := splitN(s, '|', 4)
	if len(parts) > 0 {
		e.TS = parts[0]
	}
	if len(parts) > 1 {
		e.Author = parts[1]
	}
	if len(parts) > 2 {
		fmt.Sscanf(parts[2], "%d", &e.Size)
	}
	if len(parts) > 3 {
		e.Note = parts[3]
	}
}

func splitN(s string, sep byte, n int) []string {
	var out []string
	start := 0
	for i := 0; i < len(s) && len(out) < n-1; i++ {
		if s[i] == sep {
			out = append(out, s[start:i])
			start = i + 1
		}
	}
	out = append(out, s[start:])
	return out
}
