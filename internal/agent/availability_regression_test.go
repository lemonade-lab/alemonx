package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"
)

func TestAvailabilityTornTail(t *testing.T) {
	m := NewTaskManager(NewTaskStoreAt(t.TempDir()))
	m.EmitExternal("job", Event{Text: "before"})
	f, e := os.OpenFile(m.store.eventsPath("job"), os.O_WRONLY|os.O_APPEND, 0600)
	if e != nil {
		t.Fatal(e)
	}
	_, e = f.WriteString(`{"id":2,"text":`)
	if e != nil {
		t.Fatal(e)
	}
	f.Close()
	cold := NewTaskManager(NewTaskStoreAt(m.store.TasksDir()))
	cold.EmitExternal("job", Event{Text: "after"})
	rows, e := cold.Events("job", 0)
	if e != nil {
		t.Fatal(e)
	}

	raw, err := os.ReadFile(filepath.Join(cold.store.TasksDir(), "job", "events.jsonl"))
	if err != nil || !json.Valid(bytes.Split(raw, []byte{'\n'})[0]) {
		t.Fatalf("prefix damaged: %v", err)
	}
	files, err := filepath.Glob(filepath.Join(cold.store.TasksDir(), "job", "events.partial-*"))
	if err != nil || len(files) != 1 {
		t.Fatalf("tail backup: %v %v", files, err)
	}
	orphan, err := os.ReadFile(files[0])
	if err != nil || string(orphan) != `{"id":2,"text":` {
		t.Fatalf("tail not preserved: %q %v", orphan, err)
	}
	if len(rows) != 2 || rows[1].ID != 2 || rows[1].Text != "after" {
		t.Error("missing committed event after partial tail")
	}
}
func TestAvailabilityLateLease(t *testing.T) {
	repo, err := NewSQLiteOpsRepository(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer repo.Close()
	if err = repo.Enqueue(AlertDelivery{ID: "a", NextAttempt: time.Now().Add(-time.Hour)}); err != nil {
		t.Fatal(err)
	}
	var leases [2]string
	for i := range 2 {
		if i == 1 {
			if _, err = repo.db.Exec("UPDATE alert_deliveries SET updated=? WHERE id='a'", time.Now().UTC().Add(-2*time.Minute).Format(time.RFC3339Nano)); err != nil {
				t.Fatal(err)
			}
		}
		items, err := repo.ClaimDue(context.Background(), 1)
		if err != nil || len(items) != 1 {
			t.Fatal("claim", i, err, len(items))
		}
		leases[i] = items[0].Lease
	}
	if err = repo.Ack("a", leases[0]); err != ErrStaleDelivery {
		t.Fatalf("expired acknowledgement: %v", err)
	}
	if err = repo.Fail("a", leases[0], time.Now(), "outdated"); err != ErrStaleDelivery {
		t.Fatalf("expired failure: %v", err)
	}
	if err = repo.Ack("a", leases[1]); err != nil {
		t.Fatal(err)
	}
	if err = repo.Fail("a", leases[0], time.Now(), "late result"); err != ErrStaleDelivery {
		t.Fatalf("late failure: %v", err)
	}
	var state string
	if err = repo.db.QueryRow("SELECT status FROM alert_deliveries WHERE id='a'").Scan(&state); err != nil {
		t.Fatal(err)
	}
	if state != "acked" {
		t.Error("late failure changed acknowledged delivery to", state)
	}
}

func TestAvailabilityRollbackDeletion(t *testing.T) {
	root := t.TempDir()
	store := NewSnapshotStoreAt(t.TempDir())
	file := filepath.Join(root, "note.txt")
	if err := os.WriteFile(file, []byte("original"), 0600); err != nil {
		t.Fatal(err)
	}
	item, err := store.Capture("test", root, "note.txt")
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(file, []byte("edited"), 0600); err != nil {
		t.Fatal(err)
	}
	item.AfterHash = HashBytes([]byte("edited"))
	if err = store.Save("test", []FileSnapshot{item}); err != nil {
		t.Fatal(err)
	}
	if err = os.Remove(file); err != nil {
		t.Fatal(err)
	}
	conflicts, err := store.Rollback("test", root, false)
	if _, stat := os.Stat(file); !os.IsNotExist(stat) || err == nil || len(conflicts) == 0 {
		t.Error("external deletion silently undone")
	}
}

func TestAvailabilityRecreatedFileAndBatchConflict(t *testing.T) {
	root := t.TempDir()
	store := NewSnapshotStoreAt(t.TempDir())
	var batch []FileSnapshot
	for _, name := range []string{"first", "second"} {
		path := filepath.Join(root, name)
		if err := os.WriteFile(path, []byte("before"), 0600); err != nil {
			t.Fatal(err)
		}
		snap, err := store.Capture("x", root, name)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(path, []byte("after"), 0600); err != nil {
			t.Fatal(err)
		}
		snap.AfterHash = HashBytes([]byte("after"))
		batch = append(batch, snap)
	}
	batch[1].AfterDeleted = true
	batch[1].AfterHash = ""
	if err := store.Save("x", batch); err != nil {
		t.Fatal(err)
	}
	conflicts, err := store.Rollback("x", root, false)
	if len(conflicts) != 1 || err == nil {
		t.Fatalf("recreated file conflict: %v %v", conflicts, err)
	}
	check := func(want string) {
		t.Helper()
		got, err := os.ReadFile(filepath.Join(root, "first"))
		if err != nil || string(got) != want {
			t.Fatalf("first file %q %v", got, err)
		}
	}
	check("after")
	if err = os.Remove(filepath.Join(root, "second")); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := store.Rollback("x", root, false); err != nil {
			t.Fatal(err)
		}
		check("before")
	}
}

func TestAvailabilityUnterminatedValidRecordAndGaps(t *testing.T) {
	store := NewTaskStoreAt(t.TempDir())
	if err := store.AppendEvent("cold", TaskEvent{ID: 4}); err != nil {
		t.Fatal(err)
	}
	path := store.eventsPath("cold")
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(path, raw[:len(raw)-1], 0600); err != nil {
		t.Fatal(err)
	}
	cold := NewTaskManager(NewTaskStoreAt(store.TasksDir()))
	cold.EmitExternal("cold", Event{Text: "next"})
	events, err := cold.Events("cold", 4)
	if err != nil || len(events) != 1 || events[0].ID != 5 {
		t.Fatal(err, len(events))
	}
	bad := append([]byte("invalid\n"), raw...)
	if err = os.WriteFile(path, bad, 0600); err != nil {
		t.Fatal(err)
	}
	reopened := NewTaskStoreAt(store.TasksDir())
	if err = reopened.AppendEvent("cold", TaskEvent{ID: 7}); err == nil {
		t.Fatal("accepted corrupt middle")
	}
	if got, err := os.ReadFile(path); err != nil || string(got) != string(bad) {
		t.Fatal("modified corrupted log")
	}
}

func TestAvailabilityFileLeaseAcrossInstances(t *testing.T) {
	root := t.TempDir()
	a, b := NewOpsStoreAt(root), NewOpsStoreAt(root)
	if err := a.Enqueue(AlertDelivery{ID: "same"}); err != nil {
		t.Fatal(err)
	}
	results := make(chan []AlertDelivery, 2)
	for _, store := range []*OpsStore{a, b} {
		go func() {
			items, err := store.ClaimDue(context.Background(), 1)
			if err != nil {
				t.Error(err)
			}
			results <- items
		}()
	}
	jobs := append(<-results, <-results...)
	if len(jobs) != 1 {
		t.Fatalf("claims %d", len(jobs))
	}
	item := jobs[0]
	item.Updated = time.Now().Add(-2 * time.Minute)
	if err := atomicJSONFile(filepath.Join(root, "alert-delivery-same.json"), item); err != nil {
		t.Fatal(err)
	}
	next, err := b.ClaimDue(context.Background(), 1)
	if err != nil || len(next) != 1 {
		t.Fatalf("reclaim: %v", err)
	}
	if err = a.Ack("same", item.Lease); err != ErrStaleDelivery {
		t.Fatal("old claim was accepted", err)
	}
	if err = b.Ack("same", next[0].Lease); err != nil {
		t.Fatal(err)
	}
}

func TestAvailabilityWebhookReceipts(t *testing.T) {
	var first, second atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Idempotency-Key") == "" {
			t.Error("missing delivery key")
		}
		if r.URL.Path == "/one" {
			first.Add(1)
			return
		}
		if second.Add(1) == 1 {
			w.WriteHeader(503)
		}
	}))
	defer server.Close()
	repo, err := NewSQLiteOpsRepository(filepath.Join(t.TempDir(), "alerts.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer repo.Close()
	if err = repo.Enqueue(AlertDelivery{ID: "multi", Alert: Alert{ID: "a"}}); err != nil {
		t.Fatal(err)
	}
	manager := AlertManager{Queue: repo, Sinks: []AlertSink{WebhookAlertSink{URL: server.URL + "/one", Client: server.Client()}, WebhookAlertSink{URL: server.URL + "/two", Client: server.Client()}}}
	manager.RetryQueue(context.Background())
	var raw string
	if err = repo.db.QueryRow("SELECT payload FROM alert_deliveries WHERE id='multi'").Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var task AlertDelivery
	if err = json.Unmarshal([]byte(raw), &task); err != nil || len(task.Delivered) != 1 {
		t.Fatal("first sink missing", err)
	}
	if _, err = repo.db.Exec("UPDATE alert_deliveries SET next_attempt=? WHERE id='multi'", time.Now().Add(-time.Hour).Format(time.RFC3339Nano)); err != nil {
		t.Fatal(err)
	}
	manager.RetryQueue(context.Background())
	if first.Load() != 1 || second.Load() != 2 {
		t.Fatal(first.Load(), second.Load())
	}
}
