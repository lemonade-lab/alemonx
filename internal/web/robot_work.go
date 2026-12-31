package web

import (
	"context"
	"time"

	"alemonx/internal/robot"
)

// Keep synchronous API contracts, but publish work before starting subprocesses.
// The caller holds the directory until it has handed off to any long-lived process.
func (s *server) beginRobotWork(parent context.Context, root, action string) (context.Context, func(error) error, func(), error) {
	progress := new(robot.PackageProgress)
	ctx, cancel := context.WithCancel(robot.WithPackageProgress(parent, progress))
	release := func() {}
	if root != "" {
		var err error
		release, err = robot.BeginOperation(ctx, root)
		if err != nil {
			cancel()
			return nil, nil, nil, err
		}
	}
	now := time.Now()
	task := operationTask{ID: "robot-" + now.Format("20060102150405.000000000"), Root: root, Action: action, Status: "running", CreatedAt: now, CanCancel: true, Output: "正在准备操作，等待进程输出…"}
	control := &operationControl{cancel: cancel, progress: progress}
	s.mu.Lock()
	if s.taskControls == nil {
		s.taskControls = map[string]*operationControl{}
	}
	s.taskControls[task.ID] = control
	s.prependOperationLocked(task)
	s.mu.Unlock()
	s.publishRobotEvent(robotEvent{Type: "task", TaskID: task.ID, Task: &task})
	finished := false
	finish := func(err error) error {
		if finished {
			return err
		}
		finished = true
		end := time.Now()
		snapshot := task
		snapshot.CanCancel = false
		snapshot.FinishedAt = &end
		snapshot.Status, snapshot.Output = "completed", "操作已完成。"
		s.mu.Lock()
		if control.cancelling || ctx.Err() != nil {
			err = context.Canceled
			snapshot.Status, snapshot.Output = "cancelled", "任务已取消。"
			if err != context.Canceled {
				snapshot.Error = robot.BoundedDiagnosticText(err.Error(), 4096)
			}
		} else if err != nil {
			snapshot.Status, snapshot.Output, snapshot.Error = "failed", "", robot.BoundedDiagnosticText(err.Error(), 4096)
		}
		delete(s.taskControls, task.ID)
		for i := range s.operations {
			if s.operations[i].ID == task.ID {
				s.operations[i] = snapshot
				break
			}
		}
		s.mu.Unlock()
		s.publishRobotEvent(robotEvent{Type: "task", TaskID: task.ID, Task: &snapshot})
		return err
	}
	return ctx, finish, func() {
		if !finished {
			finish(context.Canceled)
		}
		release()
		cancel()
	}, nil
}
