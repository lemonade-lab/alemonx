package agent

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestOpsProjectStoreDefaultsDisabledAndPreservesExplicitDisable(t *testing.T) {
	path := filepath.Join(t.TempDir(), "ops-projects.json")
	store := NewOpsProjectStore(path)
	if state, known, err := store.State("/robot/a"); err != nil || known || state.Enabled {
		t.Fatalf("missing state = %#v known=%v err=%v", state, known, err)
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatalf("read-only default must not create state file: %v", err)
	}
	if err := store.SetEnabled("/robot/a", false); err != nil {
		t.Fatal(err)
	}
	if err := store.MigratePolicies([]OpsPolicy{{ProjectRoot: "/robot/a"}}); err != nil {
		t.Fatal(err)
	}
	if state, known, err := store.State("/robot/a"); err != nil || !known || state.Enabled {
		t.Fatalf("explicit disabled state must win: %#v known=%v err=%v", state, known, err)
	}
}

func TestErrorFingerprintNormalizesVolatileValues(t *testing.T) {
	a := ErrorFingerprint("/srv/app", "api", "Error requestId=abc user=1001 port 127.0.0.1:3000", "src/api.ts:42")
	b := ErrorFingerprint("/srv/app", "api", "Error requestId=def user=2002 port 127.0.0.1:4000", "src/api.ts:42")
	if a != b {
		t.Fatalf("volatile values should not change fingerprint: %s != %s", a, b)
	}
}

func TestIncidentAggregatorDeduplicates(t *testing.T) {
	store := NewOpsStoreAt(t.TempDir())
	agg := NewIncidentAggregator(store)
	event := ErrorEvent{ProjectRoot: "/srv/app", ProcessName: "api", RawMessage: "TypeError: failed requestId=a", Timestamp: time.Now()}
	first, fresh, err := agg.Ingest(event)
	if err != nil || !fresh {
		t.Fatalf("first event = %#v %v %v", first, fresh, err)
	}
	second, fresh, err := agg.Ingest(event)
	if err != nil || fresh {
		t.Fatalf("duplicate event = %#v %v %v", second, fresh, err)
	}
	if second.ID != first.ID || second.Occurrences != 2 {
		t.Fatalf("dedup result = %#v", second)
	}
}

func TestOpsMonitorStopsIdempotently(t *testing.T) {
	store := NewOpsStoreAt(t.TempDir())
	count := 0
	monitor := &OpsMonitor{Interval: time.Millisecond, Aggregator: NewIncidentAggregator(store), Source: func(context.Context) ([]ErrorEvent, error) { count++; return nil, nil }}
	if err := monitor.Start(context.Background()); err != nil {
		t.Fatal(err)
	}
	time.Sleep(5 * time.Millisecond)
	_ = monitor.Stop()
	_ = monitor.Stop()
	if count == 0 {
		t.Fatal("monitor did not poll")
	}
}

func TestOpsMonitorPersistsEventDeduplication(t *testing.T) {
	dir := t.TempDir()
	store := NewOpsStoreAt(dir)
	event := ErrorEvent{ProjectRoot: "/project", ProcessName: "app", RawMessage: "Error: failed at src/app.ts:1"}
	m := &OpsMonitor{Aggregator: NewIncidentAggregator(store), Source: func(context.Context) ([]ErrorEvent, error) { return []ErrorEvent{event}, nil }, Interval: time.Hour}
	seen := 0
	m.OnIncident = func(Incident, bool) { seen++ }
	if err := m.Start(context.Background()); err != nil {
		t.Fatal(err)
	}
	time.Sleep(10 * time.Millisecond)
	_ = m.Stop()
	if seen != 1 {
		t.Fatalf("expected one incident, got %d", seen)
	}
	m2 := &OpsMonitor{Aggregator: NewIncidentAggregator(NewOpsStoreAt(dir)), Source: func(context.Context) ([]ErrorEvent, error) { return []ErrorEvent{event}, nil }, Interval: time.Hour}
	seen = 0
	m2.OnIncident = func(Incident, bool) { seen++ }
	_ = m2.Start(context.Background())
	time.Sleep(10 * time.Millisecond)
	_ = m2.Stop()
	if seen != 0 {
		t.Fatalf("persisted duplicate should not wake AI, got %d", seen)
	}
}

type testLogBatchSource struct{}

func (testLogBatchSource) ReadBatch(context.Context, string, string, LogCursor) (LogBatch, error) {
	return LogBatch{LogPath: "/tmp/app.log", Device: 1, Inode: 2, Offset: 42, Lines: []string{"Error: failed at src/app.ts:1"}}, nil
}

func TestOpsMonitorLogBatchPersistsFileCursor(t *testing.T) {
	store := NewOpsStoreAt(t.TempDir())
	monitor := &OpsMonitor{Aggregator: NewIncidentAggregator(store), CursorStore: store, BatchSource: testLogBatchSource{}, BatchRoots: []string{"/project"}, BatchProcess: func(context.Context, string) []string { return []string{"app"} }, Interval: time.Hour}
	if err := monitor.Start(context.Background()); err != nil {
		t.Fatal(err)
	}
	time.Sleep(10 * time.Millisecond)
	_ = monitor.Stop()
	cursor, err := store.GetLogCursor("/project", "app")
	if err != nil || cursor.Offset != 42 || cursor.LogPath != "/tmp/app.log" || cursor.Inode != 2 {
		t.Fatalf("cursor=%+v err=%v", cursor, err)
	}
}

func TestMonitorReportsRecurringOutageAfterHealthyPoll(t *testing.T) {
	outages := []OpsSignal{{ProjectRoot: "robot", ProcessName: "pm2", Status: "offline"}}
	count := 0
	m := &OpsMonitor{Signals: func(context.Context) ([]OpsSignal, error) { return outages, nil }, OnSignal: func(OpsSignal) { count++ }}
	m.poll(context.Background())
	m.poll(context.Background())
	if count != 1 {
		t.Fatal("one outage was counted twice")
	}
	saved := outages
	outages = nil
	m.poll(context.Background())
	outages = saved
	m.poll(context.Background())
	if count != 2 {
		t.Fatal("recurring outage was lost")
	}
}
