package api

import (
	"strings"
	"testing"
)

// INV-RESIZE-POSITIVE-DIMS guard proof: resize applies only for cols>0 && rows>0.
func TestResizeDimsValidGuard(t *testing.T) {
	cases := []struct {
		cols, rows uint16
		want       bool
	}{
		{80, 24, true},
		{1, 1, true},
		{0, 24, false},
		{80, 0, false},
		{0, 0, false},
	}
	for _, c := range cases {
		if got := resizeDimsValid(c.cols, c.rows); got != c.want {
			t.Errorf("resizeDimsValid(%d,%d) = %v, want %v", c.cols, c.rows, got, c.want)
		}
	}
}

// Performance budget constant: per-client output pump buffer is 256.
func TestOutChanCapBudget(t *testing.T) {
	if outChanCap != 256 {
		t.Errorf("outChanCap = %d, want 256", outChanCap)
	}
}

// validSessionName: trim, required, and the code-point bound shared by create and rename.
func TestValidSessionName(t *testing.T) {
	cases := []struct {
		raw, want string
		ok        bool
	}{
		{"build", "build", true},
		{"  build  ", "build", true},
		{"", "", false},
		{" \t\n ", "", false},
		{strings.Repeat("a", 64), strings.Repeat("a", 64), true},
		{strings.Repeat("a", 65), "", false},
		{" " + strings.Repeat("界", 64) + " ", strings.Repeat("界", 64), true},
		{strings.Repeat("界", 65), "", false},
	}
	for _, c := range cases {
		got, ok := validSessionName(c.raw)
		if got != c.want || ok != c.ok {
			t.Errorf("validSessionName(%q) = (%q, %v), want (%q, %v)", c.raw, got, ok, c.want, c.ok)
		}
	}
}
