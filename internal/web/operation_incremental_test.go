package web

import (
	"fmt"
	"path/filepath"
	"testing"
)

func TestIncrementalSnapshotCommitAndRecovery(t *testing.T) {
	path := filepath.Join(t.TempDir(), "events.db")
	store := newOperationEventStore(path)
	defer store.Close()
	tasks := make([]operationTask, operationHistoryLimit+2)
	for i := range tasks {
		tasks[i] = operationTask{ID: fmt.Sprint(i), Status: "completed", Output: "old"}
	}
	tasks[len(tasks)-1].Status = "running"
	tasks[0].Steps = []operationStep{{Message: "first"}}
	write := func() {
		t.Helper()
		if _, err := store.append("robot", "task", nil, tasks); err != nil {
			t.Fatal(err)
		}
	}
	write()
	if _, err := store.db.Exec(`CREATE TABLE changes(id TEXT);
 CREATE TRIGGER track_update AFTER UPDATE ON operation_snapshots BEGIN INSERT INTO changes VALUES(new.id); END;
 CREATE TRIGGER reject_insert BEFORE INSERT ON event_journal BEGIN SELECT RAISE(ABORT,'journal failure'); END;`); err != nil {
		t.Fatal(err)
	}
	tasks[0].Steps[0].Message = "next"
	tasks[0].Output = "new"
	if _, err := store.append("robot", "output", nil, tasks); err == nil {
		t.Fatal("expected journal failure")
	}
	if got := store.snapshot(); len(got) != operationHistoryLimit+1 || got[0].Output != "old" {
		t.Fatal("rollback failed")
	}
	if _, err := store.db.Exec("DROP TRIGGER reject_insert"); err != nil {
		t.Fatal(err)
	}
	write()
	write()
	var count int
	if err := store.db.QueryRow("SELECT COUNT(*) FROM changes").Scan(&count); err != nil || count != 1 {
		t.Fatalf("updates=%d err=%v", count, err)
	}
	tasks[len(tasks)-1].Status = "completed"
	tasks[1], tasks[2] = tasks[2], tasks[1]
	write()
	if err := store.Close(); err != nil {
		t.Fatal(err)
	}
	reopened := newOperationEventStore(path)
	defer reopened.Close()
	got := reopened.snapshot()
	if len(got) != operationHistoryLimit || got[0].Output != "new" || got[0].Steps[0].Message != "next" || got[1].ID != "2" {
		t.Fatal("snapshot mismatch on restart")
	}
}
