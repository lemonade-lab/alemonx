package robot

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strings"
)

var uncertainReload = errors.New("无法确认重载结果，请核对实例和日志后手动处理")
var sensitiveChange = regexp.MustCompile("(?i)(^|/)(node_modules|[^/]*migrat[^/]*|database|schema|prisma|drizzle|patches|package-lock.json|npm-shrinkwrap.json|yarn.lock|pnpm-lock.yaml|bun.lockb?|.gitmodules|.npmrc)(/|$)|[.](sql|sqlite|db)$")

var changedLink = regexp.MustCompile("(?m)^:(120000|160000|[0-9]+ (120000|160000))")

func commitID(path, ref string) string {
	out, err := gitRun(path, "rev-parse", "--verify", ref+"^{commit}")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(out)
}
func rollbackRef(branch, head string) string { return "refs/alemonx/rollback/" + head + "/" + branch }

// Only activate code changes in place. Never run package managers or migrations.
func checkPluginDiff(path, from, to string) error {
	raw, err := gitRun(path, "diff", "--raw", "--no-renames", from, to, "--")
	if err != nil || changedLink.MatchString(raw) {
		return errors.New("请手动检查链接或子模块变更")
	}
	files, err := gitRun(path, "diff", "--no-renames", "--name-only", "-z", from, to, "--")
	if err != nil {
		return errors.New("无法核对插件差异")
	}
	for _, f := range strings.Split(files, "\x00") {
		if sensitiveChange.MatchString(f) || (filepath.Base(f) == "package.json" && f != "package.json") {
			return errors.New("涉及依赖或数据文件，请手动检查版本")
		}
		if f != "package.json" {
			continue
		}
		var manifests [2]map[string]any
		for i, rev := range []string{from, to} {
			raw, e := gitRun(path, "show", rev+":package.json")
			if e != nil || json.Unmarshal([]byte(raw), &manifests[i]) != nil || manifests[i] == nil {
				return errors.New("插件清单无效")
			}
			for _, field := range []string{"version", "description", "keywords", "author", "homepage"} {
				delete(manifests[i], field)
			}
		}
		if !reflect.DeepEqual(manifests[0], manifests[1]) {
			return errors.New("插件依赖、入口或运行配置变化，请手动检查版本")
		}
	}
	return nil
}

func (m Manager) RollbackBackpackPlugin(root, name string) (Result, error) {
	item, err := m.localPackage(root, name)
	if err != nil {
		return Result{}, err
	}
	if !isLocalPackageRepository(item.Path) {
		return Result{}, errors.New("仅支持 Git 插件")
	}
	return m.prepareRevision(root, item, "", true, false, nil)
}
func (m Manager) prepareRevision(root string, item LocalPackage, to string, rollback, preview bool, batch *Backup) (Result, error) {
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
	if err = checkPluginDiff(path, from, to); err != nil {
		return result, err
	}
	if !rollback {
		if preview {
			result.Output = "预检通过，更新前将自动备份"
			if offline {
				result.Output = "仅同步离线代码，无法验证运行版本"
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
		// A backup can take time. Never activate on a replacement process.
		now, e := m.RuntimeAppPort(root, "server.status", 0)
		if e != nil || (offline && now.Runtime != nil) || (!offline && (now.Runtime == nil || now.Runtime.Instance != info.Runtime.Instance)) {
			return result, errors.New("备份后实例状态发生变化，已取消更新")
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
	if err = switchTo(from, to); err != nil {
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
		if restore := switchTo(to, from); restore != nil {
			return result, fmt.Errorf("%w，未恢复：%v", err, restore)
		}
		if restore := verify(from, before.Commands); restore != nil {
			return result, fmt.Errorf("%w，已恢复代码但原插件未通过验证：%v", err, restore)
		}
		return result, fmt.Errorf("%w，已自动恢复并验证 %s", err, from[:8])
	}
	result.Output += fmt.Sprintf("%s 已切换并验证 %s → %s", item.Name, from[:8], to[:8])
	return result, nil
}
