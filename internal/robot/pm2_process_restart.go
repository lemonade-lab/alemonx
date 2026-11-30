package robot

import (
	"context"
	"errors"
	"strconv"
)

// RestartPM2Process restarts one already-running registration. It never
// registers a new process or falls back to restarting the whole project.
func (Manager) RestartPM2Process(ctx context.Context, root string, id, expectedPID int) (Result, error) {
	path, err := projectPath(root)
	if err != nil {
		return Result{}, err
	}
	name, args, err := installedPM2Launcher(path)
	if err != nil {
		return Result{}, err
	}
	processes, err := observePM2Daemon(ctx, path)
	if err != nil {
		return Result{}, err
	}
	if err := validatePM2RestartTarget(path, id, expectedPID, processes); err != nil {
		return Result{}, err
	}
	if err := ctx.Err(); err != nil {
		return Result{}, err
	}
	output, err := run(path, name, append(args, "restart", strconv.Itoa(id))...)
	if err != nil {
		err = errors.New(RedactRuntimeLog(err.Error()))
	}
	return Result{Path: path, Output: RedactRuntimeLog(output)}, err
}

func validatePM2RestartTarget(root string, id, expectedPID int, processes []PM2Process) error {
	if id < 0 || expectedPID <= 0 {
		return errors.New("请指定 PM2 进程 ID 和诊断返回的当前 PID")
	}
	for _, process := range processes {
		if process.ID != id {
			continue
		}
		if !sameWorkspacePath(root, process.CWD) {
			break
		}
		if process.Status != "online" || process.PID != expectedPID {
			return errors.New("PM2 进程状态或 PID 已变化，请重新核对运行状态")
		}
		return nil
	}
	return errors.New("当前机器人没有该 PM2 进程")
}
