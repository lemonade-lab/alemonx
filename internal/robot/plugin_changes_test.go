package robot

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestManifestDiffPrivacy(t *testing.T) {
	var old, next map[string]any
	if json.Unmarshal([]byte(`{"dependencies":{"removed":"^1"},"engines":{"node":">=18"}}`), &old) != nil ||
		json.Unmarshal([]byte(`{"dependencies":{"demo":"git+https://private-token@example.com/repo"},"engines":{"node":">=22"},"alemonjs":{"config":[{"name":"profile","type":"object","config":[{"name":"apiKey","type":"string","required":true,"default":"private-default"}]}]}}`), &next) != nil {
		t.Fatal("fixture")
	}
	rows, err := describeChanges(old, next)
	if err != nil || len(rows) != 5 || rows[0].Before != ">=18" || rows[0].After != ">=22" || rows[2].Name != "profile.apiKey" || !strings.Contains(rows[2].After, "必填") || rows[4].Action != "移除" {
		t.Fatalf("unexpected changes %v %v", rows, err)
	}
	raw, _ := json.Marshal(rows)
	if strings.Contains(string(raw), "private-") {
		t.Fatal("secret in diff")
	}
	if _, err = configurationFields([]any{false}); err == nil {
		t.Fatal("invalid schema accepted")
	}
}
