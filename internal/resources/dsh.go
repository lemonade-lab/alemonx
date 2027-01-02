package resources

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

const dshEntry = "node_modules/@deepseek-ai/dsh/lib/bin.js"

const dshWebIndex = "node_modules/@deepseek-ai/dsh-web-frontend/dist/index.html"

var dshRequiredFiles = []string{dshEntry, dshWebIndex, "plugins/robot-panel/package.json", "plugins/robot-panel/index.js", "plugins/robot-panel/client.js", "plugins/workspace-entry/package.json", "plugins/workspace-entry/index.js", "plugins/workspace-entry/client.js", "plugins/approval-bridge/package.json", "plugins/approval-bridge/index.js", "plugins/approval-bridge/session-resume.js", "plugins/approval-bridge/network.js"}

func completeDSHPackage(dir string) bool {
	for _, name := range append([]string{".complete"}, dshRequiredFiles...) {
		info, err := os.Lstat(filepath.Join(dir, filepath.FromSlash(name)))
		if err != nil || !info.Mode().IsRegular() {
			return false
		}
	}
	return true
}

// DSHProgram is a passive lookup. Startup, restoration and status polling
// must not install dependencies or require npm.
func DSHProgram() (string, error) {
	mu.Lock()
	defer mu.Unlock()
	if embedded == nil || workspaceRoot == "" {
		return "", fmt.Errorf("DSH 工作区尚未初始化")
	}
	if entry := materialized["dsh"]; entry != "" {
		root := entry
		for range strings.Split(dshEntry, "/") {
			root = filepath.Dir(root)
		}
		if completeDSHPackage(root) {
			return entry, nil
		}
	}
	recipe := dshRecipe()
	if recipe == nil {
		return "", fmt.Errorf("缺少 DSH 依赖清单")
	}
	digest, err := dshRecipeID(recipe)
	if err != nil {
		return "", err
	}
	target := filepath.Join(dshPackageBase(), digest)
	if !completeDSHPackage(target) {
		return "", ErrDSHNotInstalled
	}
	entry := filepath.Join(target, filepath.FromSlash(dshEntry))
	materialized["dsh"] = entry
	return entry, nil
}

func dshPackageBase() string {
	return filepath.Join(workspaceRoot, "dsh", "packages", runtime.GOOS+"-"+runtime.GOARCH)
}

func publishDSH(staging, target, entry string) (string, error) {
	base := filepath.Dir(target)
	for _, required := range dshRequiredFiles {
		if info, err := os.Lstat(filepath.Join(staging, filepath.FromSlash(required))); err != nil || !info.Mode().IsRegular() {
			return "", fmt.Errorf("DSH 程序包缺少 %s", required)
		}
	}
	if err := os.WriteFile(filepath.Join(staging, ".complete"), []byte("1\n"), 0600); err != nil {
		return "", err
	}
	// Validate the replacement first. Quarantine the damaged program only;
	// never delete old contents or touch runtimes/events while repairing.
	backup := ""
	if _, err := os.Lstat(target); err == nil {
		backup, err = os.MkdirTemp(base, ".damaged-")
		if err != nil {
			return "", err
		}
		backup = filepath.Join(backup, filepath.Base(target))
		if err := os.Rename(target, backup); err != nil {
			return "", err
		}
	} else if !os.IsNotExist(err) {
		return "", err
	}
	if err := os.Rename(staging, target); err != nil {
		if backup != "" {
			if restoreErr := os.Rename(backup, target); restoreErr != nil {
				return "", fmt.Errorf("DSH 修复发布失败：%v；原目录保留于 %s（恢复失败：%v）", err, backup, restoreErr)
			}
		}
		return "", err
	}
	if backup != "" {
		log.Printf("DSH 程序目录已自动修复；原目录保留于 %s", backup)
	}
	return entry, nil
}
