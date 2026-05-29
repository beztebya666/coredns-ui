// Package dnsq is a small dig-like DNS query tool used by the UI to test
// resolution through CoreDNS (or any DNS server) from inside the cluster.
package dnsq

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/miekg/dns"
)

// Record is a single resource record in a response section.
type Record struct {
	Name  string `json:"name"`
	TTL   uint32 `json:"ttl"`
	Type  string `json:"type"`
	Class string `json:"class"`
	Data  string `json:"data"`
}

// Result is the outcome of a DNS query.
type Result struct {
	Server     string   `json:"server"`
	Proto      string   `json:"proto"`
	Question   string   `json:"question"`
	QType      string   `json:"qtype"`
	Rcode      string   `json:"rcode"`
	TimeMs     float64  `json:"timeMs"`
	Answer     []Record `json:"answer"`
	Authority  []Record `json:"authority"`
	Additional []Record `json:"additional"`
	Flags      []string `json:"flags"`
	MsgSize    int      `json:"msgSize"`
	Raw        string   `json:"raw"`
	Error      string   `json:"error,omitempty"`
}

// SupportedTypes lists the query types the UI offers.
func SupportedTypes() []string {
	t := []string{"A", "AAAA", "CNAME", "MX", "TXT", "SRV", "NS", "PTR", "SOA", "CAA", "NAPTR", "ANY"}
	return t
}

// Query performs a DNS lookup. server is host:port (default :53 added if missing),
// proto is "udp" or "tcp".
func Query(name, qtype, server, proto string) Result {
	if proto != "tcp" {
		proto = "udp"
	}
	if !strings.Contains(server, ":") {
		server += ":53"
	}
	name = dns.Fqdn(strings.TrimSpace(name))
	qt, ok := dns.StringToType[strings.ToUpper(strings.TrimSpace(qtype))]
	if !ok {
		qt = dns.TypeA
		qtype = "A"
	}
	res := Result{Server: server, Proto: proto, Question: name, QType: strings.ToUpper(qtype)}

	m := new(dns.Msg)
	m.SetQuestion(name, qt)
	m.RecursionDesired = true

	c := &dns.Client{Net: proto, Timeout: 5 * time.Second}
	r, rtt, err := c.Exchange(m, server)
	if err != nil {
		res.Error = err.Error()
		return res
	}
	res.TimeMs = float64(rtt.Microseconds()) / 1000.0
	res.Rcode = dns.RcodeToString[r.Rcode]
	res.MsgSize = r.Len()
	res.Raw = r.String()
	if r.Authoritative {
		res.Flags = append(res.Flags, "aa")
	}
	if r.RecursionAvailable {
		res.Flags = append(res.Flags, "ra")
	}
	if r.Truncated {
		res.Flags = append(res.Flags, "tc")
	}
	res.Answer = toRecords(r.Answer)
	res.Authority = toRecords(r.Ns)
	res.Additional = toRecords(r.Extra)
	return res
}

func toRecords(rrs []dns.RR) []Record {
	var out []Record
	for _, rr := range rrs {
		if rr == nil {
			continue
		}
		h := rr.Header()
		if h.Rrtype == dns.TypeOPT {
			continue
		}
		full := rr.String()
		data := full
		// RR.String() is "name\tttl\tclass\ttype\tdata"
		if parts := strings.SplitN(full, "\t", 5); len(parts) == 5 {
			data = parts[4]
		}
		out = append(out, Record{
			Name:  h.Name,
			TTL:   h.Ttl,
			Type:  dns.TypeToString[h.Rrtype],
			Class: dns.ClassToString[h.Class],
			Data:  data,
		})
	}
	return out
}

// PresetTargets returns useful in-cluster names to test quickly.
func PresetTargets() []string {
	p := []string{
		"kubernetes.default.svc.cluster.local",
		"kube-dns.kube-system.svc.cluster.local",
		"coredns-ui.coredns-ui.svc.cluster.local",
		"google.com",
		"github.com",
	}
	sort.Strings(p)
	return p
}

// FmtError standardises error strings.
func FmtError(err error) string { return fmt.Sprintf("%v", err) }
