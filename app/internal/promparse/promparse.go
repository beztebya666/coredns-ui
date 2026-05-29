// Package promparse is a tiny, dependency-free parser for the Prometheus text
// exposition format. It extracts exactly what coredns-ui needs: metric name,
// label set, and float value per sample. Histograms are exposed as their raw
// _bucket / _sum / _count samples which the collector aggregates.
package promparse

import (
	"bufio"
	"io"
	"math"
	"strconv"
	"strings"
)

// Sample is a single parsed metric line.
type Sample struct {
	Name   string
	Labels map[string]string
	Value  float64
}

// Parse reads Prometheus text format and returns all samples.
func Parse(r io.Reader) []Sample {
	var out []Sample
	sc := bufio.NewScanner(r)
	sc.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || line[0] == '#' {
			continue
		}
		s, ok := parseLine(line)
		if ok {
			out = append(out, s)
		}
	}
	return out
}

func parseLine(line string) (Sample, bool) {
	var s Sample
	s.Labels = map[string]string{}

	// metric name ends at '{' or first space
	brace := strings.IndexByte(line, '{')
	space := strings.IndexByte(line, ' ')
	if brace >= 0 && (space < 0 || brace < space) {
		s.Name = line[:brace]
		end := strings.IndexByte(line[brace:], '}')
		if end < 0 {
			return s, false
		}
		labelStr := line[brace+1 : brace+end]
		parseLabels(labelStr, s.Labels)
		rest := strings.TrimSpace(line[brace+end+1:])
		v, ok := parseValue(rest)
		if !ok {
			return s, false
		}
		s.Value = v
		return s, true
	}
	if space < 0 {
		return s, false
	}
	s.Name = line[:space]
	v, ok := parseValue(strings.TrimSpace(line[space+1:]))
	if !ok {
		return s, false
	}
	s.Value = v
	return s, true
}

func parseLabels(in string, dst map[string]string) {
	i := 0
	n := len(in)
	for i < n {
		// key
		eq := strings.IndexByte(in[i:], '=')
		if eq < 0 {
			return
		}
		key := strings.TrimSpace(in[i : i+eq])
		j := i + eq + 1
		if j >= n || in[j] != '"' {
			return
		}
		j++
		var b strings.Builder
		for j < n {
			c := in[j]
			if c == '\\' && j+1 < n {
				nx := in[j+1]
				switch nx {
				case 'n':
					b.WriteByte('\n')
				case '"':
					b.WriteByte('"')
				case '\\':
					b.WriteByte('\\')
				default:
					b.WriteByte(nx)
				}
				j += 2
				continue
			}
			if c == '"' {
				j++
				break
			}
			b.WriteByte(c)
			j++
		}
		dst[key] = b.String()
		// skip to next comma
		for j < n && (in[j] == ',' || in[j] == ' ') {
			j++
		}
		i = j
	}
}

func parseValue(s string) (float64, bool) {
	// value may be followed by an optional timestamp; take first field
	if sp := strings.IndexByte(s, ' '); sp >= 0 {
		s = s[:sp]
	}
	switch s {
	case "+Inf":
		return math.Inf(1), true
	case "-Inf":
		return math.Inf(-1), true
	case "NaN":
		return 0, true
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0, false
	}
	return v, true
}

// Index groups samples by metric name for quick lookup.
type Index map[string][]Sample

// Build indexes samples by name.
func Build(samples []Sample) Index {
	idx := Index{}
	for _, s := range samples {
		idx[s.Name] = append(idx[s.Name], s)
	}
	return idx
}

// Sum returns the total value of all samples for a metric name.
func (ix Index) Sum(name string) float64 {
	var t float64
	for _, s := range ix[name] {
		t += s.Value
	}
	return t
}

// SumBy aggregates a metric's value grouped by a single label key.
func (ix Index) SumBy(name, label string) map[string]float64 {
	m := map[string]float64{}
	for _, s := range ix[name] {
		m[s.Labels[label]] += s.Value
	}
	return m
}

// First returns the first sample value for a metric (for gauges) and whether found.
func (ix Index) First(name string) (Sample, bool) {
	if v, ok := ix[name]; ok && len(v) > 0 {
		return v[0], true
	}
	return Sample{}, false
}
