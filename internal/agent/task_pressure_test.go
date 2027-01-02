package agent

import (
	"context"
	"fmt"
	"slices"
	"sync"
	"testing"
	"time"
)

func TestTaskEventPressure(t *testing.T) {
	m := NewTaskManager(NewTaskStoreAt(t.TempDir()))
	var wg sync.WaitGroup
	const count = 2000
	var delays [8][]time.Duration
	start := time.Now()
	for i := range delays {
		wg.Add(1)
		go func() {
			defer wg.Done()
			id := fmt.Sprintf("load-%d", i)
			for n := 1; n <= count; n++ {
				before := time.Now()
				m.EmitExternal(id, Event{Turn: n, Text: "progress"})
				events, err := m.Events(id, int64(n-1))
				delays[i] = append(delays[i], time.Since(before))
				if err != nil || len(events) != 1 || events[0].ID != int64(n) || events[0].Turn != n {
					t.Errorf("%s event %d: %v", id, n, err)
					return
				}
			}
		}()
	}
	wg.Wait()
	elapsed := time.Since(start)
	samples := slices.Concat(delays[:]...)
	slices.Sort(samples)
	if len(samples) > 0 {
		t.Logf("events=%d elapsed=%v rate=%.0f/s p95=%v p99=%v max=%v", len(samples), elapsed, float64(len(samples))/elapsed.Seconds(), samples[len(samples)*95/100], samples[len(samples)*99/100], samples[len(samples)-1])
	}
}

func TestRunnerPressure(t *testing.T) {
	m := NewTaskManager(NewTaskStoreAt(t.TempDir()))
	const count = 10000
	gate := make(chan struct{})
	started := make(chan string, 12)
	begin := time.Now()
	for i := 0; i < 12; i++ {
		id := fmt.Sprint(i)
		_, err := m.Create(AgentTask{ID: id}, func(ctx context.Context, task AgentTask, emit func(Event)) (string, error) {
			started <- task.ID
			select {
			case <-gate:
			case <-ctx.Done():
				return "", ctx.Err()
			}
			for n := 1; n <= count; n++ {
				emit(Event{Text: fmt.Sprint(n), Turn: 1})
			}
			return "", nil
		})
		if err != nil {
			t.Fatal(err)
		}
		if err = m.Start(id); err != nil {
			t.Fatal(err)
		}
	}
	for range maxActiveTasks {
		select {
		case <-started:
		case <-time.After(time.Second):
			t.Fatal("startup timeout")
		}
	}
	if m.ready.Len() != 8 {
		t.Fatal("unexpected concurrency")
	}
	if err := m.Cancel("4"); err != nil {
		t.Fatal(err)
	}
	before := time.Now()
	if err := m.Cancel("0"); err != nil {
		t.Fatal(err)
	}
	select {
	case next := <-started:
		if next != "5" {
			t.Fatal(next)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("queue stalled")
	}
	t.Log("cancel to next start", time.Since(before))
	close(gate)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	service := TaskService{Manager: m}
	for i := 1; i < 12; i++ {
		id := fmt.Sprint(i)
		if i == 4 {
			if task, _ := m.Get(id); task.Status != TaskCancelled {
				t.Fatal(task.Status)
			}
			continue
		}
		result, err := service.Wait(ctx, id)
		if err != nil || result.Status != TaskCompleted {
			t.Fatalf("%s %v %v", id, result.Status, err)
		}
	}
	elapsed := time.Since(begin)
	t.Logf("100000 events %v %.0f/s", elapsed, 100000/elapsed.Seconds())
	for i := 1; i < 12; i++ {
		if i == 4 {
			continue
		}
		events, err := m.Events(fmt.Sprint(i), 0)
		if err != nil || len(events) != count {
			t.Fatalf("%d events %v", len(events), err)
		}
		for j, e := range events {
			if e.ID != int64(j+1) || e.Text != fmt.Sprint(j+1) {
				t.Fatal(i, j, e.ID)
			}
		}
	}
}

func TestConcurrentEventRestart(t *testing.T) {
	dir := t.TempDir()
	m := NewTaskManager(NewTaskStoreAt(dir))
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range 200 {
				m.EmitExternal("shared", Event{Text: fmt.Sprint(i, "/", j)})
			}
		}()
	}
	wg.Wait()
	restarted := NewTaskManager(NewTaskStoreAt(dir))
	restarted.EmitExternal("shared", Event{Text: "done"})
	events, err := restarted.Events("shared", 0)
	if err != nil || len(events) != 1601 {
		t.Fatalf("events=%d err=%v", len(events), err)
	}
	seen := map[string]bool{}
	for i, e := range events {
		if e.ID != int64(i+1) || seen[e.Text] {
			t.Fatal(i, e.ID, e.Text)
		}
		seen[e.Text] = true
	}
}

func TestSparseReplayAndQueuedRecovery(t *testing.T) {
	dir := t.TempDir()
	m := NewTaskManager(NewTaskStoreAt(dir))
	for i := range 385 {
		m.EmitExternal("log", Event{Text: fmt.Sprint(i)})
	}
	cold := NewTaskManager(NewTaskStoreAt(dir))
	for _, cursor := range []int64{-1, 0, 127, 128, 129, 255, 256, 383, 384, 385, 400} {
		events, err := cold.Events("log", cursor)
		if err != nil || len(events) != max(0, 385-int(max(cursor, 0))) {
			t.Fatalf("cursor %d: %d %v", cursor, len(events), err)
		}
		for i, e := range events {
			if e.ID != max(cursor, 0)+int64(i)+1 {
				t.Fatalf("cursor %d id %d", cursor, e.ID)
			}
		}
	}
	if n := len(cold.store.eventLog("log").offsets); n != 4 {
		t.Fatalf("index size %d", n)
	}
	if err := m.store.SaveTask(AgentTask{ID: "queued", Status: TaskQueued}); err != nil {
		t.Fatal(err)
	}
	if err := cold.ReconcileStartup(); err != nil {
		t.Fatal(err)
	}
	if task, err := cold.Get("queued"); err != nil || task.Status != TaskPaused {
		t.Fatal(task.Status, err)
	}
}

func TestPendingCancellationDoesNotRun(t *testing.T) {
	m := NewTaskManager(NewTaskStoreAt(t.TempDir()))
	gate := make(chan struct{})
	runner := func(ctx context.Context, task AgentTask, emit func(Event)) (string, error) {
		if task.ID == "waiting" {
			t.Error("cancelled task ran")
		}
		<-gate
		return "", nil
	}
	var ids []string
	for i := range maxActiveTasks + 1 {
		id := fmt.Sprint(i)
		if i == maxActiveTasks {
			id = "waiting"
		}
		if _, err := m.Create(AgentTask{ID: id}, runner); err != nil {
			t.Fatal(err)
		}
		if err := m.Start(id); err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	err := m.SetStatus("waiting", TaskCancelled, "")
	close(gate)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	service := TaskService{Manager: m}
	for _, id := range ids {
		result, err := service.Wait(ctx, id)
		if err != nil || (id == "waiting" && result.Status != TaskCancelled) {
			t.Fatal(id, result.Status, err)
		}
	}
}

func TestCancelPersistenceFailureKeepsQueue(t *testing.T) {
	store := NewTaskStoreAt(t.TempDir())
	m := NewTaskManager(store)
	// Reserve all slots so the task is admitted without starting a runner.
	m.active = maxActiveTasks
	_, err := m.Create(AgentTask{ID: "queued"}, func(context.Context, AgentTask, func(Event)) (string, error) {
		t.Error("unexpected launch")
		return "", nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if err = m.Start("queued"); err != nil {
		t.Fatal(err)
	}
	original := store.dir
	store.dir = store.taskPath("queued")
	if err = m.Cancel("queued"); err == nil {
		t.Fatal("expected persist failure")
	}
	store.dir = original
	if m.ready.Len() != 1 || m.tasks["queued"].pending.Err() != nil {
		t.Fatal("lost pending task")
	}
	if err = m.Cancel("queued"); err != nil {
		t.Fatal(err)
	}
	if task, err := store.LoadTask("queued"); err != nil || task.Status != TaskCancelled || m.ready.Len() != 0 {
		t.Fatal(task.Status, err)
	}
}
