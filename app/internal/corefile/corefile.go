// Package corefile parses a CoreDNS Corefile (Caddyfile syntax) into a
// structured set of server blocks and plugins for display, and validates it.
package corefile

import (
	"fmt"
	"strings"
)

// Plugin is a directive inside a server block.
type Plugin struct {
	Name string   `json:"name"`
	Args string   `json:"args"`
	Body []string `json:"body,omitempty"`
}

// ServerBlock is one CoreDNS server block (zones + plugins).
type ServerBlock struct {
	Zones   []string `json:"zones"`
	Plugins []Plugin `json:"plugins"`
}

// Parse turns a Corefile into structured server blocks. It is tolerant of
// formatting and never panics on malformed input.
func Parse(text string) []ServerBlock {
	var blocks []ServerBlock
	var cur *ServerBlock
	var curPlugin *Plugin
	depth := 0
	var pendingHeader string

	for _, raw := range strings.Split(text, "\n") {
		line := stripComment(raw)
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		// allow trailing brace separated: "name args {"
		opens := strings.HasSuffix(line, "{")
		closes := line == "}"

		if closes {
			switch depth {
			case 2:
				if cur != nil && curPlugin != nil {
					cur.Plugins = append(cur.Plugins, *curPlugin)
					curPlugin = nil
				}
				depth = 1
			case 1:
				if cur != nil {
					blocks = append(blocks, *cur)
					cur = nil
				}
				depth = 0
			default:
				if depth > 0 {
					depth--
				}
			}
			continue
		}

		head := line
		if opens {
			head = strings.TrimSpace(strings.TrimSuffix(line, "{"))
		}

		switch depth {
		case 0:
			if head == "" && pendingHeader != "" {
				head = pendingHeader
				pendingHeader = ""
			}
			if opens {
				cur = &ServerBlock{Zones: splitFields(head)}
				depth = 1
			} else {
				// header without brace yet (brace on next line)
				pendingHeader = head
			}
		case 1:
			name, args := firstWord(head)
			if opens {
				curPlugin = &Plugin{Name: name, Args: args}
				depth = 2
			} else if cur != nil {
				cur.Plugins = append(cur.Plugins, Plugin{Name: name, Args: args})
			}
		default: // depth >= 2, inside a plugin block
			if opens {
				depth++ // nested block; keep raw
			}
			if curPlugin != nil {
				curPlugin.Body = append(curPlugin.Body, head)
			}
		}
	}
	// flush unclosed (malformed) block so the user still sees something
	if curPlugin != nil && cur != nil {
		cur.Plugins = append(cur.Plugins, *curPlugin)
	}
	if cur != nil {
		blocks = append(blocks, *cur)
	}
	return blocks
}

// Validate performs lightweight structural validation (brace balance, empty).
func Validate(text string) error {
	if strings.TrimSpace(text) == "" {
		return fmt.Errorf("Corefile is empty")
	}
	depth := 0
	line := 0
	for _, raw := range strings.Split(text, "\n") {
		line++
		s := stripComment(raw)
		for _, c := range s {
			switch c {
			case '{':
				depth++
			case '}':
				depth--
				if depth < 0 {
					return fmt.Errorf("unexpected '}' on line %d", line)
				}
			}
		}
	}
	if depth != 0 {
		return fmt.Errorf("unbalanced braces: %d block(s) not closed", depth)
	}
	if !strings.Contains(text, "{") {
		return fmt.Errorf("no server block found (expected 'zone {{ ... }}')")
	}
	return nil
}

// PluginNames returns the unique plugin names used across all blocks.
func PluginNames(blocks []ServerBlock) []string {
	seen := map[string]bool{}
	var out []string
	for _, b := range blocks {
		for _, p := range b.Plugins {
			if !seen[p.Name] {
				seen[p.Name] = true
				out = append(out, p.Name)
			}
		}
	}
	return out
}

func stripComment(s string) string {
	inQuote := false
	for i, c := range s {
		if c == '"' {
			inQuote = !inQuote
		}
		if c == '#' && !inQuote {
			return s[:i]
		}
	}
	return s
}

func splitFields(s string) []string {
	f := strings.Fields(s)
	if f == nil {
		return []string{}
	}
	return f
}

func firstWord(s string) (name, rest string) {
	s = strings.TrimSpace(s)
	i := strings.IndexAny(s, " \t")
	if i < 0 {
		return s, ""
	}
	return s[:i], strings.TrimSpace(s[i+1:])
}
