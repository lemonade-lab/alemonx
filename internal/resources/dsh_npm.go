package resources

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"time"

	"alemonx/internal/processutil"
	"alemonx/internal/systemnetwork"
)

var ErrDSHNotInstalled = errors.New("首次打开将通过 npm 自动准备 DSH")
var dshInstall sync.Mutex

func dshRecipe() fs.FS {
	if embedded == nil {
		return nil
	}
	recipe, err := fs.Sub(embedded, "packages/dsh")
	if err != nil {
		return nil
	}
	if _, err := fs.Stat(recipe, "package-lock.json"); err != nil {
		return nil
	}
	return recipe
}

func DSHOnDemand() bool {
	mu.Lock()
	defer mu.Unlock()
	return dshRecipe() != nil
}

func dshRecipeID(recipe fs.FS) (string, error) {
	h := sha256.New()
	err := fs.WalkDir(recipe, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		data, err := fs.ReadFile(recipe, name)
		if err != nil {
			return err
		}
		fmt.Fprintf(h, "%s:%x\n", name, sha256.Sum256(data))
		return nil
	})
	if err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func InstallDSH(ctx context.Context) error {
	dshInstall.Lock()
	defer dshInstall.Unlock()
	mu.Lock()
	recipe, root, base := dshRecipe(), workspaceRoot, dshPackageBase()
	mu.Unlock()
	if recipe == nil || root == "" {
		return errors.New("当前环境未配置 DSH 依赖")
	}
	digest, err := dshRecipeID(recipe)
	if err != nil {
		return err
	}
	target := filepath.Join(base, digest)
	if completeDSHPackage(target) {
		return nil
	}
	if err := os.MkdirAll(base, 0700); err != nil {
		return err
	}
	lock, err := os.OpenFile(filepath.Join(base, ".install.lock"), os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	defer lock.Close()
	if err = lockDSHPackage(lock); err != nil {
		return err
	}
	defer unlockDSHPackage(lock)
	if completeDSHPackage(target) {
		return nil
	}
	stage, err := os.MkdirTemp(base, ".npm-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(stage)
	if err = os.CopyFS(stage, recipe); err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, 15*time.Minute)
	defer cancel()
	args := []string{"ci", "--ignore-scripts", "--no-audit", "--no-fund", "--omit=dev", "--prefer-offline", "--fetch-retries=2", "--maxsockets=6", "--cache", filepath.Join(stage, ".cache")}
	cmd, err := dshNPM(ctx, args)
	if err != nil {
		return err
	}
	processutil.HideWindow(cmd)
	cleanup, err := systemnetwork.ApplyCommand(cmd)
	if err != nil {
		return err
	}
	defer cleanup()
	cmd.Dir = stage
	cmd.WaitDelay = 5 * time.Second
	if err = cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return fmt.Errorf("DSH 安装超时或中断：%w", ctx.Err())
		}
		return fmt.Errorf("DSH 下载失败，请检查网络和可用空间后重试：%w", err)
	}
	if err = os.RemoveAll(filepath.Join(stage, ".cache")); err != nil {
		return err
	}
	_, err = publishDSH(stage, target, filepath.Join(target, filepath.FromSlash(dshEntry)))
	return err
}

// Desktop launchers may have a different PATH from a terminal. Prefer the npm
// CLI belonging to the selected Node runtime. On Windows npm.cmd is a batch
// wrapper; invoke the JS entry with node.exe directly.
func dshNPM(ctx context.Context, args []string) (*exec.Cmd, error) {
	mu.Lock()
	program, env := nodeProgram, append([]string(nil), nodeEnvironment...)
	mu.Unlock()
	path, err := exec.LookPath(program)
	if err != nil {
		return nil, errors.New("打开 DSH 需要 Node.js 和 npm，请先在环境管理中配置 Node.js")
	}
	bin := filepath.Dir(path)
	candidates := []string{filepath.Join(bin, "node_modules/npm/bin/npm-cli.js"), filepath.Join(bin, "../lib/node_modules/npm/bin/npm-cli.js")}
	if npm, err := exec.LookPath("npm"); err == nil {
		if resolved, err := filepath.EvalSymlinks(npm); err == nil && filepath.Base(resolved) == "npm-cli.js" {
			candidates = append(candidates, resolved)
		}
		candidates = append(candidates, filepath.Join(filepath.Dir(npm), "node_modules/npm/bin/npm-cli.js"))
	}
	for _, cli := range candidates {
		if info, err := os.Stat(cli); err == nil && info.Mode().IsRegular() {
			cmd := exec.CommandContext(ctx, path, append([]string{cli}, args...)...)
			if len(env) > 0 {
				cmd.Env = env
			}
			return cmd, nil
		}
	}
	if runtime.GOOS != "windows" {
		if npm, err := exec.LookPath("npm"); err == nil {
			cmd := exec.CommandContext(ctx, npm, args...)
			if len(env) > 0 {
				cmd.Env = env
			}
			return cmd, nil
		}
	}
	return nil, errors.New("未找到 npm，请在环境管理中检查 Node.js 安装")
}
