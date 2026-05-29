// Package promql is a tiny client for a Prometheus HTTP API. coredns-ui can run
// purely off its built-in scraper, OR additionally connect to a real Prometheus
// to read live values and reconcile which CoreDNS metrics it actually has.
package promql

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type Client struct {
	base string
	hc   *http.Client
}

func New(base string) *Client {
	base = strings.TrimRight(strings.TrimSpace(base), "/")
	return &Client{base: base, hc: &http.Client{Timeout: 6 * time.Second}}
}

func (c *Client) Enabled() bool { return c.base != "" }
func (c *Client) URL() string   { return c.base }

// Ping checks reachability and returns the Prometheus version if available.
func (c *Client) Ping(ctx context.Context) (bool, string, error) {
	if !c.Enabled() {
		return false, "", fmt.Errorf("prometheus not configured")
	}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/api/v1/status/buildinfo", nil)
	resp, err := c.hc.Do(req)
	if err != nil {
		return false, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode == 200 {
		var b struct {
			Data struct {
				Version string `json:"version"`
			} `json:"data"`
		}
		_ = json.NewDecoder(resp.Body).Decode(&b)
		return true, b.Data.Version, nil
	}
	// fall back to health endpoint (older Prometheus / restricted)
	req2, _ := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/-/healthy", nil)
	r2, err := c.hc.Do(req2)
	if err != nil {
		return false, "", err
	}
	defer r2.Body.Close()
	if r2.StatusCode == 200 {
		return true, "", nil
	}
	return false, "", fmt.Errorf("HTTP %d", resp.StatusCode)
}

type vecResult struct {
	Metric map[string]string `json:"metric"`
	Value  []interface{}     `json:"value"`
}

// Instant runs an instant query and returns the result vector.
func (c *Client) Instant(ctx context.Context, expr string) ([]vecResult, error) {
	if !c.Enabled() {
		return nil, fmt.Errorf("prometheus not configured")
	}
	u := c.base + "/api/v1/query?query=" + url.QueryEscape(expr)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	resp, err := c.hc.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("prometheus HTTP %d", resp.StatusCode)
	}
	var b struct {
		Status string `json:"status"`
		Data   struct {
			ResultType string      `json:"resultType"`
			Result     []vecResult `json:"result"`
		} `json:"data"`
		Error string `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&b); err != nil {
		return nil, err
	}
	if b.Status != "success" {
		return nil, fmt.Errorf("query error: %s", b.Error)
	}
	return b.Data.Result, nil
}

// ScalarSum runs an instant query and sums the scalar values of the result vector.
// Returns (value, present). present is false when the series doesn't exist.
func (c *Client) ScalarSum(ctx context.Context, expr string) (float64, bool) {
	res, err := c.Instant(ctx, expr)
	if err != nil || len(res) == 0 {
		return 0, false
	}
	var sum float64
	for _, r := range res {
		if len(r.Value) == 2 {
			if s, ok := r.Value[1].(string); ok {
				if f, e := strconv.ParseFloat(s, 64); e == nil {
					sum += f
				}
			}
		}
	}
	return sum, true
}
