package robot

import (
	"errors"
	"fmt"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
)

var runtimeFile = regexp.MustCompile(`(?i)^(data|logs|storage|runtime-data|alemon\.config\.yaml\.console)(/|$)|(^|/)(\.env(\..*)?|alemon\.config\.ya?ml)$|\.(sqlite3?|db)(-(wal|shm|journal))?$|\.log$`)
var migrationFile = regexp.MustCompile(`(?i)(^|/)([^/]*migrat[^/]*|database|schema|prisma|drizzle)(/|$)|\.sql$`)
var guardedFile = regexp.MustCompile(`(?i)(^|/)(node_modules|patches|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|\.gitmodules|\.npmrc|\.yarnrc(\.yml)?)(/|$)`)
var publicVersion = regexp.MustCompile(`^[~^]?v?[0-9]+(\.[0-9]+){0,2}(-[a-zA-Z0-9.-]+)?$`)

func (p *UpdatePlan) classify(files string) {
	for _, f := range strings.Split(files, "\x00") {
		if f == "" {
			continue
		}
		p.ChangedFiles++
		switch {
		case runtimeFile.MatchString(f):
			p.DataFiles = append(p.DataFiles, f)
		case guardedFile.MatchString(f) || (f != "package.json" && filepath.Base(f) == "package.json"):
			p.ManualFiles = append(p.ManualFiles, f)
		case migrationFile.MatchString(f):
			p.Migrations = append(p.Migrations, f)
		default:
			continue
		}
		p.SensitiveFiles++
	}
}

// Check both committed changes and local edits before any checkout, including
// force sync. A tracked database may have changed without a release diff.
func (p *UpdatePlan) protectData(path string) error {
	dirty, err := gitRun(path, "diff", "--no-renames", "--name-only", "-z", "HEAD", "--")
	if err != nil {
		return errors.New("无法核对本地数据文件")
	}
	seen := map[string]bool{}
	for _, f := range p.DataFiles {
		seen[f] = true
	}
	for _, f := range strings.Split(dirty, "\x00") {
		if runtimeFile.MatchString(f) && !seen[f] {
			p.DataFiles = append(p.DataFiles, f)
			seen[f] = true
		}
	}
	if len(p.DataFiles) > 0 {
		return fmt.Errorf("禁止覆盖运行数据，请先备份并移出 Git 跟踪：%s", strings.Join(p.DataFiles, "、"))
	}
	return nil
}

func (p *UpdatePlan) checkManifest(old, next map[string]any) error {
	for _, k := range []string{"version", "description", "keywords", "author", "homepage", "gitHead"} {
		delete(old, k)
		delete(next, k)
	}
	for _, k := range []string{"dependencies", "optionalDependencies", "devDependencies"} {
		if reflect.DeepEqual(old[k], next[k]) {
			continue
		}
		for i, m := range []map[string]any{old, next} {
			if m[k] == nil {
				continue
			}
			deps, ok := m[k].(map[string]any)
			if !ok {
				return errors.New("插件依赖声明无效")
			}
			for name, value := range deps {
				other := old
				if i == 0 {
					other = next
				}
				others, _ := other[k].(map[string]any)
				if reflect.DeepEqual(others[name], value) {
					continue
				}
				v, ok := value.(string)
				if !ok || !packageNamePattern.MatchString(name) || !publicVersion.MatchString(v) {
					return errors.New("含非标准依赖来源或版本，请手动检查")
				}
			}
		}
		p.SyncDependencies = true
		delete(old, k)
		delete(next, k)
	}
	// Test commands are not install hooks. Keep lifecycle, entry and host changes gated.
	for _, m := range []map[string]any{old, next} {
		if scripts, ok := m["scripts"].(map[string]any); ok {
			for k := range scripts {
				if k == "test" || strings.HasPrefix(k, "test:") {
					delete(scripts, k)
				}
			}
			if len(scripts) == 0 {
				delete(m, "scripts")
			}
		}
	}
	if !reflect.DeepEqual(old, next) {
		return errors.New("插件入口、运行配置或安装脚本变化，请手动检查版本")
	}
	return nil
}

// Manual sync can clean or stash untracked files before checkout.
func guardManualData(path, target string, clean bool) error {
	var p UpdatePlan
	files, err := gitRun(path, "diff", "--no-renames", "--name-only", "-z", "HEAD", target, "--")
	if err != nil {
		return errors.New("无法核对目标文件")
	}
	p.classify(files)
	if clean {
		untracked, e := gitRun(path, "ls-files", "--others", "--exclude-standard", "-z")
		if e != nil {
			return errors.New("无法核对未跟踪文件")
		}
		p.classify(untracked)
	}
	return p.protectData(path)
}

type updateApproval struct {
	Name      string `json:"name"`
	From      string `json:"from"`
	Target    string `json:"target"`
	Migration bool   `json:"migration"`
}

func (p UpdatePlan) authorize(a updateApproval, from, to string) error {
	if (a.Name != "" || a.Migration) && (a.From != from || a.Target != to) {
		return errors.New("预检版本已变化，请重新检查")
	}
	if len(p.Migrations) > 0 && !a.Migration {
		return errors.New("含数据迁移脚本，请预检并确认已备份数据库：" + strings.Join(p.Migrations, "、"))
	}
	return nil
}
