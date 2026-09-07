package api

import "testing"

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
