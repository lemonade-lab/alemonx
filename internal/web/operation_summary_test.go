package web

import (
	"encoding/json"
	"net/http/httptest"
	"testing"
)

func TestDesktopTaskSummaryPreservesDetail(t *testing.T) {
	s := &server{operations: []operationTask{{ID: "example", Status: "running", Output: "log", Data: json.RawMessage(`{"a":1}`), Steps: []operationStep{{Message: "running"}}}}}
	for _, query := range []string{"?summary=1", "", "?id=example"} {
		rec := httptest.NewRecorder()
		s.robotTasksHandler(rec, httptest.NewRequest("GET", "/api/v1/robot/tasks"+query, nil))
		if rec.Code != 200 {
			t.Fatal(query, rec.Code)
		}
		var task operationTask
		if query == "?id=example" {
			if err := json.Unmarshal(rec.Body.Bytes(), &task); err != nil {
				t.Fatal(err)
			}
		} else {
			var list []operationTask
			if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil || len(list) != 1 {
				t.Fatal(err)
			}
			task = list[0]
		}
		if task.ID != "example" || task.Status != "running" {
			t.Fatal(query)
		}
		if query == "?summary=1" {
			if task.Output != "" || len(task.Data) != 0 || len(task.Steps) != 0 {
				t.Fatal("oversized summary")
			}
		} else if task.Output != "log" || len(task.Steps) != 1 || len(task.Data) == 0 {
			t.Fatal("missing detail", query)
		}
	}
}
