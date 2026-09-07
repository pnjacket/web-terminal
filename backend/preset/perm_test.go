package preset_test

import (
	"os"
	"testing"

	"web-terminal/preset"
)

// SEC-STORE-PERM: the persisted preset store file is owner read/write only (0600).
func TestSavedFileMode0600(t *testing.T) {
	path := t.TempDir() + "/presets.json"
	pm, err := preset.NewManager(path)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}
	if err := pm.Save(preset.PresetStore{Presets: []preset.Preset{{ID: "a", Title: "T", Content: "c"}}}); err != nil {
		t.Fatalf("Save: %v", err)
	}

	info, err := os.Stat(path)
	if err != nil {
		t.Fatalf("Stat: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0600 {
		t.Fatalf("expected file mode 0600, got %o", perm)
	}
}
