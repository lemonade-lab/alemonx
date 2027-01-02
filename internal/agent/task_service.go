package agent

import (
	"context"
	"errors"
)

type TaskResult struct {
	TaskID    string
	SessionID string
	Answer    string
	Status    TaskStatus
	Error     string
}
type TaskService struct{ Manager *TaskManager }

func (s *TaskService) Create(task AgentTask, runner TaskRunner) (AgentTask, error) {
	if err := s.Validate(); err != nil {
		return AgentTask{}, err
	}
	return s.Manager.Create(task, runner)
}
func (s *TaskService) Start(id string) error                     { return s.Manager.Start(id) }
func (s *TaskService) Resume(id string, runner TaskRunner) error { return s.Manager.Resume(id, runner) }
func (s *TaskService) Cancel(id string) error                    { return s.Manager.Cancel(id) }
func (s *TaskService) Wait(ctx context.Context, id string) (TaskResult, error) {
	wake, unsubscribe, err := s.Manager.Subscribe(id)
	if err != nil {
		return TaskResult{TaskID: id}, err
	}
	defer unsubscribe()
	for {
		task, err := s.Manager.Get(id)
		if err != nil {
			return TaskResult{TaskID: id}, err
		}
		result := TaskResult{TaskID: id, SessionID: task.SessionID, Status: task.Status, Error: task.LastError}
		if task.Status == TaskCompleted || task.Status == TaskFailed || task.Status == TaskCancelled || task.Status == TaskRolledBack {
			// Only terminal results need the answer. Avoid replaying history on every wake.
			events, err := s.Manager.Events(id, 0)
			if err != nil {
				return result, err
			}
			for _, event := range events {
				if event.Type == "done" {
					result.Answer = event.Text
				}
				if event.Type == "error" && result.Error == "" {
					result.Error = event.Text
				}
			}
			return result, nil
		}
		select {
		case <-ctx.Done():
			return result, ctx.Err()
		case <-wake:
		}
	}
}
func (s *TaskService) Validate() error {
	if s == nil || s.Manager == nil {
		return errors.New("任务服务未初始化")
	}
	return nil
}
