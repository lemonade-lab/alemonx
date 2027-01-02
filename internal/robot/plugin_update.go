package robot

import (
	"context"

	"errors"
	"fmt"
	"os"
	"path/filepath"

	"regexp"
	"slices"
	"strings"
)

var uncertainReload = errors.New("无法确认重载结果，请核对实例和日志后手动处理")
var changedLink = regexp.MustCompile("(?m)^:(120000|160000|[0-9]+ (120000|160000))")

func commitID(path, ref string) string {
	out, err := gitRun(path, "rev-parse", "--verify", ref+"^{commit}")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(out)
}
func rollbackRef(branch, head string) string { return "refs/alemonx/rollback/" + head + "/" + branch }

func (m Manager) RollbackBackpackPlugin(root, name string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !isLocalPackageRepository(item.Path) {
		return Result{}, errors.New("仅支持 Git 插件")
	}
	return m.prepareRevision(root, item, "", true, nil, nil, updateApproval{})
}
func (m Manager) prepareRevision(root string, item LocalPackage, to string, rollback bool, preview *UpdatePlan, batch *Backup, approval updateApproval) (Result, error) {
	path := item.Path
	if dir, err := os.Lstat(filepath.Dir(path)); err != nil || !dir.IsDir() || !item.Valid || item.Name == "main" || !packageNamePattern.MatchString(item.Name) {
		return Result{}, errors.New("请检查背包目录和插件名")
	}
	result := Result{Path: root}
	st, err := releaseGitStatus(path)
	if err != nil || !isGitBranch(st.Branch) || st.Dirty || st.Ahead > 0 {
		return result, errors.New("请检查分支和本地改动")
	}
	from := commitID(path, "HEAD")
	if from == "" {
		return result, errors.New("无法读取当前提交")
	}
	if rollback {
		to = commitID(path, rollbackRef(st.Branch, from))
		if to == "" {
			return result, errors.New("当前版本没有回退记录")
		}
		_, err = gitRun(path, "merge-base", "--is-ancestor", to, from)
	} else {
		if to == "" || to != commitID(path, "refs/remotes/origin/"+st.Branch) {
			return result, errors.New("远程版本已变化")
		}
		_, err = gitRun(path, "merge-base", "--is-ancestor", from, to)
	}
	if err != nil || to == from {
		return result, errors.New("分支历史不匹配")
	}
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	enabled, configErr := diagnosticEnabled(root)
	if err != nil || configErr != nil {
		return result, errors.New("无法核实实例或启用配置")
	}
	ctx := context.Background()
	var before PluginHealth
	// For unlinked, disabled backpack sources, preserve file-only sync.
	_, linkErr := os.Lstat(filepath.Join(root, "node_modules", filepath.FromSlash(item.Name)))
	offline := info.Runtime == nil && !slices.Contains(enabled, item.Name) && os.IsNotExist(linkErr)
	if !offline {
		if info.Runtime == nil || !info.Runtime.ReloadSupported {
			return result, errors.New("无法在线验证此实例，请使用手动版本切换")
		}
		before, err = info.probePlugin(ctx, item)
		if err != nil {
			return result, err
		}
		m.checkPluginConfig(root, &before)
		if !slices.Contains(enabled, item.Name) || !before.Enabled {
			return result, errors.New("插件未启用或配置不一致")
		}
		if !before.Ready && !rollback {
			return result, fmt.Errorf("原插件未就绪，%s", before.Advice)
		}
	}
	if !rollback {
		if !offline {
			if err = checkEngines(ctx, info, path, to); err != nil {
				return result, err
			}
		}
	}
	var plan UpdatePlan
	if preview != nil {
		if preview.SourceCommit != from || preview.Target != to {
			return result, errors.New("预检期间插件版本已变化")
		}
		plan = *preview
	} else {
		if err = plan.describe(path, from, to); err != nil {
			return result, err
		}
		if !rollback {
			if err = plan.authorize(approval, from, to); err != nil {
				return result, err
			}
		}
	}
	if plan.SyncDependencies {
		manifest, e := m.PackageManifest(root)
		if e != nil || !manifest.WorkspacesEnabled || !slices.Contains(manifest.Workspaces, "packages/*") {
			return result, errors.New("请先开启 packages/* 背包工作区以同步依赖")
		}
	}
	if rollback && len(plan.Migrations) > 0 {
		saved, e := m.CreateBackup(ctx, root, "迁移版本回退前")
		if e != nil {
			return result, fmt.Errorf("备份失败，未回退：%w", e)
		}
		result.Output = "已备份 " + saved.ID + "，回退代码不会还原数据库。\n"
	}

	if !rollback {
		if preview != nil {
			result.Output = "预检通过，更新前将自动备份"
			if offline {
				result.Output = "仅同步离线代码，无法验证运行版本"
			}
			if plan.SyncDependencies {
				result.Output += "，将自动安装工作区依赖"
			}
			if len(plan.Migrations) > 0 {
				result.Output += "，请另行备份数据库后确认迁移"
			}
			return result, nil
		}
		if batch.ID == "" {
			saved, e := m.CreateBackup(ctx, root, "插件更新前")
			if e != nil {
				return result, fmt.Errorf("备份失败，未更新：%w", e)
			}
			*batch = saved
			result.Output = "已备份 " + saved.ID + "\n"
		}
	}
	// Backup and dependency installation can both outlive the original process.
	sameInstance := func() bool {
		now, e := m.RuntimeAppPort(root, "server.status", 0)
		if e != nil {
			return false
		}
		if offline {
			return now.Runtime == nil
		}
		return now.Runtime != nil && now.Runtime.Instance == info.Runtime.Instance
	}
	if !sameInstance() {
		return result, errors.New("备份后实例状态发生变化，已取消切换")
	}
	if !rollback {
		if commitID(path, "refs/remotes/origin/"+st.Branch) != to {
			return result, errors.New("预检版本已变化，请重新检查")
		}
		if _, err = gitRun(path, "update-ref", rollbackRef(st.Branch, to), from); err != nil {
			return result, errors.New("无法保存回退版本")
		}
	}
	switchTo := func(old, next string) error {
		current, e := releaseGitStatus(path)
		if e != nil || current.Branch != st.Branch || current.Dirty || commitID(path, "HEAD") != old {
			return errors.New("工作区已变化，停止切换")
		}
		if _, e = gitRun(path, "checkout", "--no-overwrite-ignore", "-B", st.Branch, next); e != nil {
			return errors.New("无法安全切换插件版本")
		}
		return nil
	}
	verify := func(expected string, commands int) error {
		if !sameInstance() || commitID(path, "HEAD") != expected {
			return uncertainReload
		}
		if _, e := info.reloadPlugin(ctx, item.Name); e != nil {
			return e
		}
		p, e := info.probePlugin(ctx, item)
		if e != nil || commitID(path, "HEAD") != expected {
			return uncertainReload
		}
		m.checkPluginConfig(root, &p)
		if !p.Ready {
			return fmt.Errorf("插件未就绪，%s", p.Advice)
		}
		if commands > 0 && p.Commands == 0 {
			return errors.New("重载后全部指令丢失")
		}
		return nil
	}
	syncDeps := func() error {
		if !plan.SyncDependencies {
			return nil
		}
		out, e := m.SyncWorkspaceDependencies(root)
		result.Output += out + "\n"
		return e
	}
	restore := func(cause error) error {
		if e := switchTo(to, from); e != nil {
			return fmt.Errorf("%w，未恢复：%v", cause, e)
		}
		if e := syncDeps(); e != nil {
			return fmt.Errorf("%w，代码已还原，原依赖恢复失败：%v", cause, e)
		}
		if !offline {
			if e := verify(from, before.Commands); e != nil {
				return fmt.Errorf("%w，已恢复代码但原插件未通过验证：%v", cause, e)
			}
		}
		return fmt.Errorf("%w，已恢复原版本 %s（不还原数据库）", cause, from[:8])
	}
	if err = switchTo(from, to); err != nil {
		return result, err
	}
	if err = syncDeps(); err != nil {
		err = restore(err)
		return result, err
	}
	if offline {
		result.Output += item.Name + " 已更新本地代码，未在线验证"
		return result, nil
	}
	minimum := before.Commands
	if rollback {
		minimum = 0
	}
	if err = verify(to, minimum); err != nil {
		if errors.Is(err, uncertainReload) {
			return result, err
		}
		err = restore(err)
		return result, err
	}
	result.Output += fmt.Sprintf("%s 已切换并验证 %s → %s", item.Name, from[:8], to[:8])
	return result, nil
}
