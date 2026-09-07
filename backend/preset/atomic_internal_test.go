package preset_test

import (
	"os"
	"path/filepath"
	"testing"

	"web-terminal/preset"
)

// INV-PRESETS-ATOMIC-WRITE: a failed save never corrupts the existing store —
// writes land via temp-file + rename, so the durable file is always either the
// old complete version or the new complete version, and successful saves leave
// no temp residue.
func TestSaveFailurePreservesOriginal(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "presets.json")
	pm, err := preset.NewManager(path)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}
	first := preset.PresetStore{Presets: []preset.Preset{{ID: "a", Title: "First", Content: "one"}}}
	if err := pm.Save(first); err != nil {
		t.Fatalf("initial Save: %v", err)
	}
	original, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}

	if err := os.Chmod(dir, 0o500); err != nil {
		t.Fatalf("Chmod: %v", err)
	}
	t.Cleanup(func() { _ = os.Chmod(dir, 0o700) })

	second := preset.PresetStore{Presets: []preset.Preset{{ID: "b", Title: "Second", Content: "two"}}}
	if err := pm.Save(second); err == nil {
		t.Fatal("expected Save to fail in a read-only directory")
	}

	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("ReadFile after failed save: %v", err)
	}
	if string(after) != string(original) {
		t.Fatalf("file mutated by failed save:\nwant %q\ngot  %q", original, after)
	}
	reloaded, err := preset.NewManager(path)
	if err != nil {
		t.Fatalf("reloaded store not parseable: %v", err)
	}
	if got := reloaded.Get(); len(got.Presets) != 1 || got.Presets[0].Title != "First" {
		t.Fatalf("reloaded store lost original presets: %+v", got)
	}
}

func TestSaveLeavesNoTempResidue(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "presets.json")
	pm, err := preset.NewManager(path)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}
	for i, title := range []string{"one", "two", "three"} {
		store := preset.PresetStore{Presets: []preset.Preset{{ID: string(rune('a' + i)), Title: title, Content: title}}}
		if err := pm.Save(store); err != nil {
			t.Fatalf("Save %d: %v", i, err)
		}
	}
	if _, err := os.Stat(path + ".tmp"); !os.IsNotExist(err) {
		t.Fatalf("expected no %s residue, stat err: %v", path+".tmp", err)
	}
}
