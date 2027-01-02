package robot

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/goccy/go-yaml"
)

// LocalPackageStatus is a local, side-effect-free health snapshot. It never
// fetches a remote: checking a backpack must not unexpectedly use the network.
type LocalPackageStatus struct {
	Rollback         bool     `json:"rollback,omitempty"`
	Current          string   `json:"current,omitempty"`
	Name             string   `json:"name"`
	Enabled          bool     `json:"enabled"`
	Source           string   `json:"source"`
	Branch           string   `json:"branch,omitempty"`
	Repository       string   `json:"repository,omitempty"`
	Dirty            bool     `json:"dirty,omitempty"`
	Ahead            int      `json:"ahead,omitempty"`
	WorkspaceEnabled bool     `json:"workspaceEnabled"`
	ConfigComplete   bool     `json:"configComplete"`
	Issues           []string `json:"issues"`
}

type LocalPackageChange struct {
	Path   string `json:"path"`
	Status string `json:"status"`
}

type LocalPackageStash struct {
	Ref       string `json:"ref"`
	CreatedAt int64  `json:"createdAt"`
	Message   string `json:"message"`
}

type localPackageGitConfiguration struct {
	Repository string `json:"repository"`
	Branch     string `json:"branch"`
}

// ConfigureLocalPackageGit attaches a trusted backpack directory to a remote
// without replacing its files. For a non-Git directory it creates local refs
// for the chosen remote branch but deliberately does not check it out: the
// existing plugin code remains runnable until the user explicitly switches a
// version.
func (m Manager) ConfigureLocalPackageGit(root, name, raw string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !item.Valid {
		return Result{}, errors.New("背包插件缺少有效 package.json")
	}
	var config localPackageGitConfiguration
	if err := json.Unmarshal([]byte(raw), &config); err != nil {
		return Result{}, errors.New("Git 地址配置无效")
	}
	config.Repository = strings.TrimSpace(config.Repository)
	config.Branch = strings.TrimSpace(config.Branch)
	if err := validLocalPackageGitRemote(config.Repository); err != nil {
		return Result{}, err
	}
	if !isGitBranch(config.Branch) {
		return Result{}, errors.New("请选择有效的 Git 分支")
	}
	newRepository := !isLocalPackageRepository(item.Path)
	if newRepository {
		if output, initErr := gitRun(item.Path, "init"); initErr != nil {
			return Result{Path: item.Path, Output: output}, fmt.Errorf("初始化插件 Git 工作区失败：%w", initErr)
		}
	}
	if output, remoteErr := gitRun(item.Path, "remote", "get-url", "origin"); remoteErr == nil && strings.TrimSpace(output) != "" {
		if output, setErr := gitRun(item.Path, "remote", "set-url", "origin", config.Repository); setErr != nil {
			return Result{Path: item.Path, Output: output}, fmt.Errorf("更新插件 Git 地址失败：%w", setErr)
		}
	} else if output, addErr := gitRun(item.Path, "remote", "add", "origin", config.Repository); addErr != nil {
		return Result{Path: item.Path, Output: output}, fmt.Errorf("保存插件 Git 地址失败：%w", addErr)
	}
	refspec := localPackageBranchRefspec(config.Branch)
	output, fetchErr := gitRun(item.Path, "fetch", "origin", refspec)
	if fetchErr != nil {
		return Result{Path: item.Path, Output: output}, fmt.Errorf("Git 地址已保存，但无法拉取 %s 分支：%w", config.Branch, fetchErr)
	}
	if newRepository {
		if branchOutput, branchErr := gitRun(item.Path, "branch", "-f", config.Branch, "origin/"+config.Branch); branchErr != nil {
			return Result{Path: item.Path, Output: branchOutput}, fmt.Errorf("无法建立本地 Git 分支：%w", branchErr)
		}
		if headOutput, headErr := gitRun(item.Path, "symbolic-ref", "HEAD", "refs/heads/"+config.Branch); headErr != nil {
			return Result{Path: item.Path, Output: headOutput}, fmt.Errorf("无法设置插件 Git 分支：%w", headErr)
		}
	}
	if !newRepository {
		branch, _ := gitRun(item.Path, "symbolic-ref", "--quiet", "--short", "HEAD")
		if strings.TrimSpace(branch) != config.Branch {
			args := []string{"checkout", config.Branch}
			if _, err := gitRun(item.Path, "show-ref", "--verify", "--quiet", "refs/heads/"+config.Branch); err != nil {
				args = []string{"checkout", "--no-track", "-b", config.Branch, "origin/" + config.Branch}
			}
			if output, err := gitRun(item.Path, args...); err != nil {
				return Result{Path: item.Path, Output: output}, fmt.Errorf("无法切换插件分支（请先保存本地修改）：%w", err)
			}
		}
	}
	if !newRepository {
		return Result{Path: item.Path, Output: "已保存 Git 地址并切换到 " + config.Branch + " 分支。可刷新提交列表并选择版本。"}, nil
	}
	return Result{Path: item.Path, Output: "已保存 Git 地址并拉取 " + config.Branch + " 分支。现有插件文件未被覆盖；请在版本页选择“切换”或“强制切换”后再替换代码。"}, nil
}

func validLocalPackageGitRemote(repository string) error {
	if repository == "" || strings.ContainsAny(repository, " \r\n\t") || strings.HasPrefix(repository, "-") {
		return errors.New("请填写有效的 Git 地址")
	}
	if strings.HasPrefix(repository, "git@") {
		if !strings.Contains(repository, ":") || strings.ContainsAny(repository, " ") {
			return errors.New("请填写有效的 SSH Git 地址")
		}
		return nil
	}
	if !strings.HasPrefix(repository, "https://") && !strings.HasPrefix(repository, "ssh://") && !strings.HasPrefix(repository, "file://") {
		return errors.New("Git 地址仅支持 HTTPS、SSH 或本地 file 地址")
	}
	return nil
}

func (m Manager) localPackage(root, name string) (LocalPackage, error) {
	items, err := m.LocalPackages(root)
	if err != nil {
		return LocalPackage{}, err
	}
	for _, item := range items {
		if item.Name == name {
			return item, nil
		}
	}
	return LocalPackage{}, errors.New("背包中没有这个本地插件包")
}

func (m Manager) LocalPackageStatus(root, name string) (LocalPackageStatus, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return LocalPackageStatus{}, err
	}
	status := LocalPackageStatus{Name: item.Name, Source: "directory", Issues: []string{}}
	if !item.Valid {
		status.Issues = append(status.Issues, "缺少有效 package.json")
		return status, nil
	}
	enabled, err := m.EnabledApps(root)
	if err != nil {
		return LocalPackageStatus{}, err
	}
	status.Enabled = containsString(enabled, item.Name)
	project, err := projectPath(root)
	if err != nil {
		return LocalPackageStatus{}, err
	}
	status.WorkspaceEnabled = packageWorkspaceEnabled(filepath.Join(project, "package.json"))
	if !status.WorkspaceEnabled {
		status.Issues = append(status.Issues, "未启用 packages 工作空间")
	}
	if isLocalPackageRepository(item.Path) {
		status.Source = "git"
		branch, _ := gitRun(item.Path, "symbolic-ref", "--quiet", "--short", "HEAD")
		status.Branch = strings.TrimSpace(branch)
		head, _ := gitRun(item.Path, "rev-parse", "--short", "HEAD")
		status.Current = strings.TrimSpace(head)
		repository, _ := gitRun(item.Path, "remote", "get-url", "origin")
		status.Repository = strings.TrimSpace(repository)
		if !isGitBranch(status.Branch) {
			status.Issues = append(status.Issues, "当前未检出有效 Git 分支")
		}
		dirty, _ := backpackGitStatus(item.Path)
		status.Dirty = strings.TrimSpace(dirty) != ""
		if status.Dirty {
			status.Issues = append(status.Issues, "存在本地修改")
		}
		if release, releaseErr := releaseGitStatus(item.Path); releaseErr == nil {
			status.Ahead = release.Ahead
			if isGitBranch(release.Branch) && !release.Dirty && release.Ahead == 0 {
				status.Rollback = commitID(item.Path, rollbackRef(release.Branch, commitID(item.Path, "HEAD"))) != ""
			}
			if status.Ahead > 0 {
				status.Issues = append(status.Issues, fmt.Sprintf("本地领先远程 %d 个提交", status.Ahead))
			}
		}
	} else {
		status.Issues = append(status.Issues, "不是 Git 插件目录")
	}
	config, configErr := m.PackageConfig(root, item.Name)
	if configErr != nil {
		status.Issues = append(status.Issues, "无法读取插件配置")
	} else {
		status.ConfigComplete = true
		for _, field := range config.Fields {
			if field.Required && isConfigEmpty(config.Values[field.Name]) && !field.DefaultConfigured() {
				status.ConfigComplete = false
				status.Issues = append(status.Issues, "缺少必填配置："+field.Name)
			}
		}
	}
	return status, nil
}

// RefreshLocalPackageHistory turns a shallow backpack checkout into a complete
// history for its checked-out branch, then fetches the branch's latest remote
// refs. This is explicit because a normal version-list request must stay fast
// and should not unexpectedly download an entire repository.
func (m Manager) RefreshLocalPackageHistory(root, name string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !item.Valid {
		return Result{}, errors.New("背包插件缺少有效 package.json")
	}
	if !isLocalPackageRepository(item.Path) {
		return Result{}, errors.New("该插件不是 Git 工作区")
	}
	branch, branchErr := gitRun(item.Path, "symbolic-ref", "--quiet", "--short", "HEAD")
	branch = strings.TrimSpace(branch)
	if branchErr != nil || !isGitBranch(branch) {
		return Result{}, errors.New("当前插件未检出有效 Git 分支")
	}
	shallow, shallowErr := gitRun(item.Path, "rev-parse", "--is-shallow-repository")
	if shallowErr != nil {
		return Result{}, errors.New("无法读取插件 Git 浅克隆状态")
	}
	args := []string{"fetch", "origin", localPackageBranchRefspec(branch)}
	output := ""
	if strings.TrimSpace(shallow) == "true" {
		args = []string{"fetch", "--unshallow", "origin", localPackageBranchRefspec(branch)}
		output = "已解除浅克隆限制并拉取完整提交记录。"
	} else {
		output = "已拉取当前分支的最新提交记录。"
	}
	gitOutput, fetchErr := gitRun(item.Path, args...)
	if fetchErr != nil {
		return Result{Path: item.Path, Output: gitOutput}, fmt.Errorf("刷新当前分支提交记录失败：%w", fetchErr)
	}
	if gitOutput = strings.TrimSpace(gitOutput); gitOutput != "" {
		output += "\n" + gitOutput
	}
	return Result{Path: item.Path, Output: output}, nil
}

func (m Manager) LocalPackageStatuses(root string) ([]LocalPackageStatus, error) {
	items, err := m.LocalPackages(root)
	if err != nil {
		return nil, err
	}
	result := make([]LocalPackageStatus, 0, len(items))
	for _, item := range items {
		status, statusErr := m.LocalPackageStatus(root, item.Name)
		if statusErr != nil {
			status = LocalPackageStatus{Name: item.Name, Issues: []string{statusErr.Error()}}
		}
		result = append(result, status)
	}
	return result, nil
}

func packageWorkspaceEnabled(manifest string) bool {
	data, err := os.ReadFile(manifest)
	if err != nil {
		return false
	}
	var values map[string]any
	if json.Unmarshal(data, &values) != nil {
		return false
	}
	workspaces := values["workspaces"]
	switch value := workspaces.(type) {
	case []any:
		return workspaceContains(value, "packages/*")
	case map[string]any:
		packages, _ := workspacePackages(value)
		return workspaceContains(packages, "packages/*")
	default:
		return false
	}
}

func (m Manager) LocalPackageChanges(root, name string) ([]LocalPackageChange, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return nil, err
	}
	if !isLocalPackageRepository(item.Path) {
		return nil, errors.New("该插件不是 Git 工作区")
	}
	output, err := backpackGitStatus(item.Path)
	if err != nil {
		return nil, errors.New("无法读取插件 Git 状态")
	}
	changes := []LocalPackageChange{}
	for _, line := range strings.Split(strings.TrimSpace(output), "\n") {
		if len(line) < 4 {
			continue
		}
		changes = append(changes, LocalPackageChange{Status: strings.TrimSpace(line[:2]), Path: strings.TrimSpace(line[3:])})
	}
	return changes, nil
}

func (m Manager) LocalPackageDiff(root, name, changePath string) (GitDiffResult, error) {
	return m.localPackageDiff(root, name, changePath, false)
}

// ManagedLocalPackageDiff uses the same path restrictions as MCP file reads.
func (m Manager) ManagedLocalPackageDiff(root, name, changePath string) (GitDiffResult, error) {
	return m.localPackageDiff(root, name, changePath, true)
}

func (m Manager) localPackageDiff(root, name, changePath string, managed bool) (GitDiffResult, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return GitDiffResult{}, err
	}
	if !isLocalPackageRepository(item.Path) {
		return GitDiffResult{}, errors.New("该插件不是独立 Git 工作区")
	}
	if managed {
		return gitDiffAtRepositoryWithPolicy(item.Path, changePath, "all", func(name string) error {
			path, err := managedProjectFile(item.Path, filepath.FromSlash(name))
			if err != nil {
				return err
			}
			info, err := os.Lstat(path)
			if os.IsNotExist(err) {
				return nil
			}
			if err != nil {
				return err
			}
			if !info.Mode().IsRegular() {
				return errors.New("只能读取普通项目文件")
			}
			return nil
		})
	}
	return gitDiffAtRepository(item.Path, changePath)
}

func (m Manager) LocalPackageStashes(root, name string) ([]LocalPackageStash, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return nil, err
	}
	if !isLocalPackageRepository(item.Path) {
		return nil, errors.New("该插件不是独立 Git 工作区")
	}
	output, err := gitRun(item.Path, "stash", "list", "--format=%gd%x1f%ct%x1f%s")
	if err != nil {
		return nil, errors.New("无法读取插件 stash")
	}
	result := []LocalPackageStash{}
	for _, line := range strings.Split(strings.TrimSpace(output), "\n") {
		parts := strings.SplitN(line, "\x1f", 3)
		if len(parts) != 3 {
			continue
		}
		var timestamp int64
		fmt.Sscanf(parts[1], "%d", &timestamp)
		result = append(result, LocalPackageStash{Ref: parts[0], CreatedAt: timestamp * 1000, Message: parts[2]})
	}
	return result, nil
}

func (m Manager) StashAndSyncLocalPackage(root, name, version string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !isLocalPackageRepository(item.Path) {
		return Result{}, errors.New("该插件不是独立 Git 工作区")
	}
	status, err := releaseGitStatus(item.Path)
	if err != nil {
		return Result{}, err
	}
	logs := []string{}
	savedHead := ""
	if status.Dirty {
		if err := guardManualData(item.Path, "HEAD", true); err != nil {
			return Result{}, err
		}
		if output, err := gitRun(item.Path, "stash", "push", "--include-untracked", "-m", "AlemonX 同步前保存"); err != nil {
			return Result{}, errors.New("无法保存插件本地修改到 stash")
		} else {
			logs = append(logs, "已保存本地修改到 Git stash。", output)
		}
	}
	if status.Ahead > 0 {
		backup := "alx-backup-" + time.Now().Format("20060102-150405")
		if output, err := gitRun(item.Path, "branch", backup, "HEAD"); err != nil {
			return Result{Path: item.Path, Output: strings.Join(logs, "\n") + "\n" + output}, errors.New("无法为本地领先提交创建备份分支")
		}
		logs = append(logs, "已创建本地提交备份分支 "+backup+"。")
		savedHead = status.Head
	}
	result, err := switchLocalPackageVersionWithBackup(root, name, version, false, savedHead)
	result.Output = strings.TrimSpace(strings.Join(append(logs, result.Output), "\n"))
	return result, err
}

func (m Manager) ApplyLocalPackageStash(root, name, ref string, drop bool) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !isLocalPackageRepository(item.Path) {
		return Result{}, errors.New("该插件不是独立 Git 工作区")
	}
	if !stashRefValid(ref) {
		return Result{}, errors.New("stash 标识无效")
	}
	args := []string{"stash", "apply", "--index", ref}
	if drop {
		args = []string{"stash", "pop", "--index", ref}
	}
	output, err := gitRun(item.Path, args...)
	if err != nil {
		return Result{Path: item.Path, Output: output}, errors.New("恢复 stash 失败；请先处理当前本地修改")
	}
	return Result{Path: item.Path, Output: "已恢复 " + ref + "。\n" + output}, nil
}

func (m Manager) DropLocalPackageStash(root, name, ref string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !isLocalPackageRepository(item.Path) {
		return Result{}, errors.New("该插件不是独立 Git 工作区")
	}
	if !stashRefValid(ref) {
		return Result{}, errors.New("stash 标识无效")
	}
	output, err := gitRun(item.Path, "stash", "drop", ref)
	if err != nil {
		return Result{Path: item.Path, Output: output}, errors.New("删除 stash 失败")
	}
	return Result{Path: item.Path, Output: "已删除 " + ref + "。"}, nil
}

func stashRefValid(ref string) bool {
	return len(ref) >= 8 && strings.HasPrefix(ref, "stash@{") && strings.HasSuffix(ref, "}")
}

// RemoveLocalPackageAndDisable removes the apps entry as part of the same
// workflow. The directory is staged first so a config failure can be rolled
// back without losing the plugin.
func (m Manager) RemoveLocalPackageAndDisable(root, name string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	staged := item.Path + ".alx-removing-" + fmt.Sprint(time.Now().UnixNano())
	if err := os.Rename(item.Path, staged); err != nil {
		return Result{}, fmt.Errorf("无法准备移除插件：%w", err)
	}
	rollback := func(cause error) (Result, error) {
		if restoreErr := os.Rename(staged, item.Path); restoreErr != nil {
			return Result{}, fmt.Errorf("%v；且无法恢复插件目录：%w", cause, restoreErr)
		}
		return Result{}, cause
	}
	_, err = m.UpdateRuntimeConfig(root, "", func(content string) (string, error) {
		return updateAppsConfig(content, func(apps yaml.MapSlice) (yaml.MapSlice, error) {
			return slices.DeleteFunc(apps, func(item yaml.MapItem) bool {
				key, _ := item.Key.(string)
				return strings.TrimSpace(key) == name
			}), nil
		})
	})
	if err != nil {
		return rollback(err)
	}
	if err := os.RemoveAll(staged); err != nil {
		return Result{Path: staged}, fmt.Errorf("已取消启用，但无法删除插件目录；目录保留在 %s：%w", staged, err)
	}
	return Result{Path: item.Path, Output: "已从背包移除 " + name + "，并取消启用。"}, nil
}

// Git commands walk upward, so a plain packages/ child must never borrow the
// robot repository's identity or allow checkout/stash operations against it.
func isLocalPackageRepository(path string) bool {
	root, err := gitRun(path, "rev-parse", "--show-toplevel")
	return err == nil && sameWorkspacePath(path, strings.TrimSpace(root))
}

// Explicitly update the ref read by history even in legacy single-branch clones.
func localPackageBranchRefspec(branch string) string {
	return "+refs/heads/" + branch + ":refs/remotes/origin/" + branch
}
