package web

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestVisibleDependencyCancellation(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("shell fixture")
	}
	root := t.TempDir()
	for name, content := range map[string]string{"package.json": `{"name":"fixture","packageManager":"yarn@1.22.22","scripts":{"dev":"exit 0"}}`, "yarn.lock": "# yarn lockfile v1\n", "yarn": "#!/bin/sh\necho '[2/4] Fetching packages...'\necho PRIVATE_FIXTURE\nsleep 20\n"} {
		if err := os.WriteFile(filepath.Join(root, name), []byte(content), 0700); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("PATH", root+":"+os.Getenv("PATH"))
	t.Setenv("ALX_TEST_AUTH_TOKEN", "fixture")
	s := &server{events: newRobotEventHub()}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	ch := s.events.subscribe()
	defer s.events.unsubscribe(ch)
	done := make(chan struct{})
	go func() {
		defer close(done)
		var req robotTaskRequest
		req.Root, req.Action = root, "dev"
		s.submitRobotTask(httptest.NewRecorder(), ctx, req, "")
	}()
	var task operationTask
	select {
	case e := <-ch:
		task = *e.Task
	case <-done:
		t.Fatal("launch ended before install")
	case <-ctx.Done():
		t.Fatal("invisible install")
	}
	if !task.CanCancel || task.Action != "prepare-dev" {
		t.Fatalf("%+v", task)
	}
	for {
		w := httptest.NewRecorder()
		s.robotTasksHandler(w, httptest.NewRequest("GET", "/api/v1/robot/tasks?id="+task.ID, nil))
		if strings.Contains(w.Body.String(), "PRIVATE_FIXTURE") {
			t.Fatal("unsanitized live output")
		}
		if strings.Contains(w.Body.String(), "Fetching packages") {
			break
		}
		select {
		case <-ctx.Done():
			t.Fatal(w.Body.String())
		case <-done:
			t.Fatal("no live progress")
		case <-time.After(25 * time.Millisecond):
		}
	}
	if _, _, _, err := s.beginRobotWork(ctx, root, "install"); err == nil {
		t.Fatal("concurrent install allowed")
	}
	w := httptest.NewRecorder()
	body, _ := json.Marshal(map[string]string{"action": "cancel", "id": task.ID})
	s.operationControlHandler(w, httptest.NewRequest("POST", "/", strings.NewReader(string(body))))
	if w.Code != 202 {
		t.Fatal(w.Body.String())
	}
	select {
	case <-done:
	case <-time.After(3 * time.Second):
		t.Fatal("child still running")
	}
	if s.operations[0].Status != "cancelled" || len(s.development) > 0 {
		t.Fatal(s.operations)
	}
}

func TestKeepActiveRobotWork(t *testing.T) {
	s := &server{}
	s.prependOperationLocked(operationTask{ID: "active", Status: "running"})
	for i := 0; i < operationHistoryLimit+5; i++ {
		s.prependOperationLocked(operationTask{Status: "completed"})
	}
	if len(s.operations) != operationHistoryLimit+1 || s.operations[operationHistoryLimit].ID != "active" {
		t.Fatal("active task lost")
	}
}
