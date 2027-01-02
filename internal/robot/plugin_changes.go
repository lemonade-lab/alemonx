package robot

import (
	"encoding/json"
	"errors"
	"reflect"
	"regexp"
	"sort"
	"strings"
)

// Only public version constraints leave the workbench. Git URLs, local paths,
// package scripts, defaults and rule bodies can all contain credentials.
type PluginChange struct {
	Group  string `json:"group"`
	Name   string `json:"name"`
	Action string `json:"action"`
	Before string `json:"before,omitempty"`
	After  string `json:"after,omitempty"`
}

var versionRange = regexp.MustCompile(`^[v0-9xX*~^>=<|. -]{1,100}$`)
var scriptKey = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9_:.-]{0,79}$`)
var configKey = regexp.MustCompile(`^[\p{L}\p{N}_.@-]{1,128}$`)

func safeRange(value any) string {
	if value == nil {
		return ""
	}
	if v, ok := value.(string); ok && versionRange.MatchString(v) {
		return v
	}
	return "非标准版本（已隐藏）"
}
func configurationFields(input any) (map[string]any, error) {
	result := map[string]any{}
	var visit func(any, string, int) error
	visit = func(raw any, prefix string, depth int) error {
		if raw == nil {
			return nil
		}
		items, ok := raw.([]any)
		if !ok || depth > 16 {
			return errors.New("无法解析配置声明")
		}
		for _, v := range items {
			field, _ := v.(map[string]any)
			name, _ := field["name"].(string)
			if !configKey.MatchString(name) {
				return errors.New("配置字段名无效")
			}
			key := prefix + name
			if _, exists := result[key]; exists {
				return errors.New("配置字段重复")
			}
			// Compare nested declarations independently, without exposing their values.
			copy := map[string]any{}
			for k, value := range field {
				if k != "config" {
					copy[k] = value
				}
			}
			result[key] = copy
			if err := visit(field["config"], key+".", depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	return result, visit(input, "", 0)
}

func fieldSummary(value any) string {
	field, ok := value.(map[string]any)
	if !ok {
		return ""
	}
	kind, _ := field["type"].(string)
	switch kind {
	case "number", "string", "object", "boolean", "array", "integer":
	default:
		kind = "其他类型"
	}
	if field["required"] == true {
		kind += " · 必填"
	} else {
		kind += " · 可选"
	}
	return kind
}

func describeChanges(before, after map[string]any) ([]PluginChange, error) {
	rows := []PluginChange{}
	add := func(group, name string, a, b any, format func(any) string) {
		if reflect.DeepEqual(a, b) {
			return
		}
		action := "变更"
		if a == nil {
			action = "新增"
		} else if b == nil {
			action = "移除"
		}
		row := PluginChange{Group: group, Name: name, Action: action}
		if format != nil {
			row.Before = format(a)
			row.After = format(b)
		}
		rows = append(rows, row)
	}
	compare := func(group string, a, b map[string]any, format func(any) string) {
		keys := map[string]bool{}
		for k := range a {
			keys[k] = true
		}
		for k := range b {
			keys[k] = true
		}
		names := make([]string, 0, len(keys))
		for k := range keys {
			names = append(names, k)
		}
		sort.Strings(names)
		for _, key := range names {
			label := key
			if group == "脚本" && !scriptKey.MatchString(key) {
				label = "非标准名称"
			} else if group != "脚本" && group != "配置" && !packageNamePattern.MatchString(key) {
				label = "非标准名称"
			}
			add(group, label, a[key], b[key], format)
		}
	}
	asMap := func(v any) map[string]any { obj, _ := v.(map[string]any); return obj }
	add("版本", "package.json", before["version"], after["version"], safeRange)
	compare("运行要求", asMap(before["engines"]), asMap(after["engines"]), safeRange)
	for _, key := range []string{"os", "cpu", "libc", "packageManager", "type", "main", "exports"} {
		add("运行要求", key, before[key], after[key], nil)
	}
	compare("脚本", asMap(before["scripts"]), asMap(after["scripts"]), nil)
	old, newer := asMap(before["alemonjs"]), asMap(after["alemonjs"])
	a, e := configurationFields(old["config"])
	if e != nil {
		return nil, e
	}
	b, e := configurationFields(newer["config"])
	if e != nil {
		return nil, e
	}
	start := len(rows)
	compare("配置", a, b, fieldSummary)
	for i := start; i < len(rows); i++ {
		row := &rows[i]
		oldField, _ := a[row.Name].(map[string]any)
		newField, _ := b[row.Name].(map[string]any)
		if oldField != nil && newField != nil {
			if !reflect.DeepEqual(oldField["default"], newField["default"]) {
				row.Action += " · 默认值变化"
			}
			if !reflect.DeepEqual(oldField["rules"], newField["rules"]) {
				row.Action += " · 校验规则变化"
			}
		}
	}
	for _, key := range []string{"config-source", "web", "platforms", "commands", "desktop"} {
		add("插件声明", key, old[key], newer[key], nil)
	}
	for _, pair := range [][2]string{{"dependencies", "依赖"}, {"optionalDependencies", "可选依赖"}, {"peerDependencies", "宿主依赖"}, {"devDependencies", "开发依赖"}} {
		compare(pair[1], asMap(before[pair[0]]), asMap(after[pair[0]]), safeRange)
	}
	return rows, nil
}

func (p *UpdatePlan) describe(path, from, to string) error {
	var versions [2]map[string]any
	for i, rev := range []string{from, to} {
		raw, err := gitRun(path, "show", rev+":package.json")
		if err != nil || len(raw) > 2<<20 || json.Unmarshal([]byte(raw), &versions[i]) != nil || versions[i] == nil {
			return errors.New("无法比较插件清单")
		}
	}
	files, err := gitRun(path, "diff", "--no-renames", "--name-only", "-z", from, to, "--")
	if err != nil {
		return errors.New("无法读取变更文件")
	}
	p.classify(files)
	if err := p.protectData(path); err != nil {
		return err
	}
	rows, err := describeChanges(versions[0], versions[1])
	if err != nil {
		return err
	}
	p.ChangeCount = len(rows)
	if len(rows) > 200 {
		rows = rows[:200]
	}
	p.Changes = rows
	if len(p.ManualFiles) > 0 {
		return errors.New("锁文件或安装配置发生变化，请手动检查：" + strings.Join(p.ManualFiles, "、"))
	}
	raw, err := gitRun(path, "diff", "--raw", "--no-renames", from, to, "--")
	if err != nil || changedLink.MatchString(raw) {
		return errors.New("请手动检查链接或子模块变更")
	}
	return p.checkManifest(versions[0], versions[1])
}
