package session

import "testing"

// Performance budget constant: per-session scrollback is capped at 1 MiB.
func TestMaxScrollbackBudget(t *testing.T) {
	if maxScrollback != 1<<20 {
		t.Errorf("maxScrollback = %d, want %d", maxScrollback, 1<<20)
	}
}
