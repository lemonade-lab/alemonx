package robot

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

type RuntimeVersions struct {
	Node      string `json:"node,omitempty"`
	Bun       string `json:"bun,omitempty"`
	Framework string `json:"alemonjs,omitempty"`
	Platform  string `json:"platform"`
	Arch      string `json:"arch"`
}
type PluginResources struct {
	RuntimeVersions
	Truncated bool `json:"truncated"`
	Plugins   []struct {
		Name   string `json:"name"`
		Count  int64  `json:"count"`
		Errors int64  `json:"errors"`
		MS     int64  `json:"ms"`
		Points []struct {
			Time      int64 `json:"time"`
			Listeners int   `json:"listeners"`
			Schedules int   `json:"schedules"`
		} `json:"points"`
		Handlers []struct {
			Time   int64 `json:"time"`
			Count  int64 `json:"count"`
			Errors int64 `json:"errors"`
			MS     int64 `json:"ms"`
		} `json:"handlers"`
	} `json:"plugins"`
	Process []struct {
		Time int64   `json:"time"`
		CPU  float64 `json:"cpu"`
		Heap int64   `json:"heap"`
		RSS  int64   `json:"rss"`
	} `json:"process"`
}

func (m Manager) PluginResources(ctx context.Context, root, name string) (*PluginResources, error) {
	if name != "" && (!packageNamePattern.MatchString(name) || len(name) > 214) {
		return nil, errors.New("插件名称无效")
	}
	info, e := m.RuntimeAppPort(root, "server.status", 0)
	if e != nil {
		return nil, e
	}
	rt := info.Runtime
	if rt == nil || !rt.ResourcesSupported || rt.Instance == "" {
		return nil, errors.New("实例未运行或不支持资源趋势，请检查框架版本")
	}
	req := map[string]any{"action": "workbench.resources", "instance": rt.Instance}
	if name != "" {
		req["package"] = name
	}
	reply, e := sendRuntime(ctx, info.endpoint, req, 5*time.Second)
	if e != nil || reply.Instance != rt.Instance || reply.Resources == nil {
		return nil, errors.New("无法核实当前实例的资源采样")
	}
	return reply.Resources, nil
}

func checkEngines(ctx context.Context, info AppPortInfo, path, to string) error {
	var pkg struct {
		Engines struct {
			Node string
			Bun  string
		}
		PeerDependencies map[string]string
		Dependencies     map[string]string
	}
	raw, e := gitRun(path, "show", to+":package.json")
	if e != nil || json.Unmarshal([]byte(raw), &pkg) != nil {
		return errors.New("无法读取目标运行要求")
	}
	framework := pkg.PeerDependencies["alemonjs"]
	if framework == "" {
		framework = pkg.Dependencies["alemonjs"]
	}
	if pkg.Engines.Node == "" && pkg.Engines.Bun == "" && framework == "" {
		return nil
	}
	rt := info.Runtime
	if rt == nil || !rt.ResourcesSupported || rt.Instance == "" {
		return errors.New("当前框架不支持核对运行版本，请先手动检查目标版本")
	}
	req := map[string]any{"action": "workbench.resources", "instance": rt.Instance, "requires": map[string]string{"node": pkg.Engines.Node, "bun": pkg.Engines.Bun, "alemonjs": framework}}
	rawReq, _ := json.Marshal(req)
	if len(rawReq) > 850 {
		return errors.New("版本要求过长，请手动检查")
	}
	reply, e := sendRuntime(ctx, info.endpoint, req, 5*time.Second)
	if e != nil || reply.Instance != rt.Instance || reply.Incompatible == nil {
		return errors.New("无法核实目标插件的运行要求")
	}
	if len(reply.Incompatible) > 0 {
		return fmt.Errorf("当前版本不满足运行要求：%s", strings.Join(reply.Incompatible, "、"))
	}
	return nil
}

type UpdatePlan struct {
	SourceCommit     string         `json:"sourceCommit"`
	SyncDependencies bool           `json:"syncDependencies"`
	Migrations       []string       `json:"migrations,omitempty"`
	DataFiles        []string       `json:"dataFiles,omitempty"`
	ManualFiles      []string       `json:"manualFiles,omitempty"`
	Changes          []PluginChange `json:"changes,omitempty"`
	ChangedFiles     int            `json:"changedFiles"`
	SensitiveFiles   int            `json:"sensitiveFiles"`
	ChangeCount      int            `json:"changeCount"`
	Name             string         `json:"name"`
	Current          string         `json:"current"`
	Target           string         `json:"target"`
	Allowed          bool           `json:"allowed"`
	Advice           string         `json:"advice"`
}

func (m Manager) PreflightPlugin(root, name string) (UpdatePlan, error) {
	plan := UpdatePlan{Name: name}
	item, e := m.localPackage(root, name)
	if e != nil {
		return plan, e
	}
	if !isLocalPackageRepository(item.Path) {
		return plan, errors.New("仅支持 Git 背包插件")
	}
	versions, e := m.LocalPackageVersions(root, name, 1)
	if e != nil {
		return plan, e
	}
	plan.Current = versions.Current
	plan.Target = versions.Latest
	if versions.Current != "" && strings.HasPrefix(versions.Latest, versions.Current) {
		plan.Advice = "已是最新版本"
		return plan, nil
	}
	from := commitID(item.Path, "HEAD")
	if from == "" || !strings.HasPrefix(from, versions.Current) || versions.Latest == "" {
		return plan, errors.New("版本已变化，请重新预检")
	}
	plan.SourceCommit = from
	if e = plan.describe(item.Path, from, versions.Latest); e != nil {
		plan.Advice = e.Error()
		return plan, nil
	}
	result, e := m.prepareRevision(root, item, versions.Latest, false, &plan, nil, updateApproval{})
	if e != nil {
		plan.Advice = e.Error()
		return plan, nil
	}
	if commitID(item.Path, "HEAD") != from {
		plan.Advice = "预检期间当前提交发生变化"
		return plan, nil
	}
	plan.Allowed = true
	plan.Advice = result.Output
	return plan, nil
}
