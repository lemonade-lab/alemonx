package web

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"time"

	"alemonx/internal/robot"
)

// The caller holds the project operation lock across preparation, transfer
// and recovery. Only the foreground task observed at the start may be stopped.
func (s *server) registerBackground(ctx context.Context, root string, settings robot.PM2RegistrationSettings, overwrite bool) (robot.Result, error) {
	s.mu.RLock()
	old, local := s.development[root]
	action := ""
	for _, task := range s.operations {
		if task.ID == old.TaskID {
			action = task.Action
			break
		}
	}
	s.mu.RUnlock()
	if local && (old.Command == nil || (action != "app" && action != "dev")) {
		return robot.Result{}, errors.New("无法确认前台任务，请先核对运行状态")
	}
	before, readErr := s.robots.RuntimeAppPort(root, "server.status", 0)
	if readErr != nil {
		return robot.Result{}, readErr
	}
	if before.Runtime != nil {
		if local && !processDescendsFrom(before.Runtime.PID, old.Command.Process.Pid) {
			return robot.Result{}, errors.New("检测到其他运行实例，未切换")
		}
		if !local && before.Runtime.Manager != "pm2" {
			return robot.Result{}, errors.New("检测到外部运行的机器人，未切换")
		}
	}
	stopped := false
	result, err := s.robots.RegisterPM2WithHandoff(root, settings, overwrite, local, func(list []robot.PM2Process) error {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if !local {
			if s.developmentRunning(root) {
				return errors.New("前台状态已变化，未切换")
			}
			return nil
		}
		for _, p := range list {
			if !robot.PM2Inactive(p) {
				return errors.New("后台已有活动进程，前台保持运行")
			}
		}
		if blockers := s.robotStartPortBlockers(root, "app"); len(blockers) > 0 {
			return errors.New(blockers[0])
		}
		if !s.stopDevelopmentTask(root, "前台", old.TaskID) {
			return errors.New("前台状态已变化，未切换")
		}
		stopped = true
		deadline := time.Now().Add(10 * time.Second)
		for s.developmentRunning(root) || processGroupAlive(old.PGID) {
			if time.Now().After(deadline) {
				return errors.New("未确认前台已退出")
			}
			time.Sleep(100 * time.Millisecond)
		}
		return s.checkTransferIdle(root)
	})
	if err == nil || !stopped {
		return result, err
	}
	if s.developmentRunning(root) || processGroupAlive(old.PGID) {
		return result, fmt.Errorf("%w。前台退出状态待确认，未重复启动", err)
	}
	// Never compensate an ambiguous or delayed PM2 start with a second login.
	if ctx.Err() != nil || errors.Is(err, robot.ErrPM2Pending) {
		return result, fmt.Errorf("%w。请核对后台状态，未重复启动", err)
	}
	for i := 0; i < 2; i++ {
		time.Sleep(300 * time.Millisecond)
		list, e := s.robots.FreshProjectProcesses(context.Background(), root)
		if e != nil {
			return result, fmt.Errorf("%w。无法核对后台，未重复启动", err)
		}
		for _, p := range list {
			if !robot.PM2Inactive(p) {
				return result, fmt.Errorf("%w。后台仍有活动进程，未重复启动", err)
			}
		}
	}
	if e := s.checkTransferIdle(root); e != nil {
		return result, fmt.Errorf("%w。未恢复前台：%v", err, e)
	}
	if e := s.launchForeground(root, action, old.Command, "后台切换失败，恢复原前台任务。"); e != nil {
		return result, fmt.Errorf("%w。恢复前台失败：%v", err, e)
	}
	if before.Runtime != nil && before.ActualPort > 0 && !before.Configured {
		now, e := s.robots.RuntimeAppPort(root, "server.status", 0)
		s.mu.RLock()
		active := s.development[root]
		s.mu.RUnlock()
		if e != nil || now.Runtime == nil || active.Command == nil || !processDescendsFrom(now.Runtime.PID, active.Command.Process.Pid) {
			return result, fmt.Errorf("%w。前台已恢复，请重新打开应用", err)
		}
		if _, e = s.robots.RuntimeAppPort(root, "server.start", before.ActualPort); e != nil {
			return result, fmt.Errorf("%w。前台已恢复，原应用端口不可用", err)
		}
	}
	return result, fmt.Errorf("%w。已恢复原前台任务", err)
}

func (s *server) checkTransferIdle(root string) error {
	info, err := s.robots.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return err
	}
	if info.Runtime != nil {
		return errors.New("检测到其他机器人实例")
	}
	if info.Configured && !s.autoPortEnabled(root) {
		if busy, _ := sniffPort(info.Port); busy {
			return errors.New("应用端口仍被占用")
		}
	}
	return nil
}

func (s *server) launchForeground(root, action string, old *exec.Cmd, note string) error {
	now := time.Now()
	id := "robot-" + now.Format("20060102150405.000000000")
	cmd := exec.Command(old.Path, old.Args[1:]...)
	cmd.Dir, cmd.Env = old.Dir, old.Env
	configureManagedProcess(cmd)
	cmd.Stdout = newOperationWriter(id, s)
	cmd.Stderr = newOperationWriter(id, s)
	if err := cmd.Start(); err != nil {
		return err
	}
	if !s.registerDevelopment(root, id, action, cmd, processGroupID(cmd), nil) {
		_ = forceStopManagedProcess(cmd)
		_ = cmd.Wait()
		return errors.New("前台已有任务")
	}
	s.addOperation(operationTask{ID: id, Root: root, Action: action, Status: "running", CreatedAt: now, Output: note + "\n"})
	go s.watchDevelopmentTask(id, root, action, cmd)
	s.startRobotLoginWatcher(root, now, false)
	time.Sleep(time.Second)
	if !s.developmentRunning(root) {
		return errors.New("进程提前退出，请检查前台日志")
	}
	return nil
}

func (s *server) switchToForeground(ctx context.Context, root string, id, pid int) error {
	if s.developmentRunning(root) {
		return errors.New("已有前台任务，未切换")
	}
	cmd, err := s.robots.PreparedScriptCommand(root, "app")
	if err != nil {
		return err
	}
	if cmd.Err != nil {
		return cmd.Err
	}
	configureRobotCBPFileTransport(&cmd.Env, root)
	if blockers := s.robotStartPortBlockers(root, "app"); len(blockers) > 0 {
		return errors.New(blockers[0])
	}
	before, err := s.robots.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return err
	}
	if before.Runtime != nil && !processDescendsFrom(before.Runtime.PID, pid) {
		return errors.New("运行实例与所选后台进程不一致")
	}
	return s.robots.SwitchPM2ToForeground(ctx, root, id, pid, func() error {
		return s.launchForeground(root, "app", cmd, "已从 PM2 切换到前台。")
	}, func() error {
		if s.developmentRunning(root) {
			return errors.New("已有其他前台任务")
		}
		return s.checkTransferIdle(root)
	})
}
