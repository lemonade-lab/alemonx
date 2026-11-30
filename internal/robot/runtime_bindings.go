package robot

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"github.com/goccy/go-yaml"
)

type RuntimeBindings struct {
	Login    string           `json:"login,omitempty"`
	QQAppID  string           `json:"qqAppId,omitempty"`
	Backends []RuntimeBackend `json:"backends,omitempty"`
}

type RuntimeBackend struct {
	Namespace   string `json:"namespace"`
	Origin      string `json:"origin"`
	ChannelMode *bool  `json:"channelMode,omitempty"`
}

var numericAppID = regexp.MustCompile(`^[0-9]{1,20}$`)
var runtimeNamespace = regexp.MustCompile(`^[A-Za-z0-9@._/-]{1,128}$`)

// runtimeBindings projects only the identifiers needed to identify a target.
// Backend credentials, connection strings, URL paths and queries are excluded.
func runtimeBindings(root string) (*RuntimeBindings, error) {
	path, err := projectPath(root)
	if err != nil {
		return nil, err
	}
	data, _, err := readRegularProjectFile(filepath.Join(path, "alemon.config.yaml"))
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, errors.New("无法读取机器人运行配置摘要")
	}
	var values map[string]any
	if err := yaml.Unmarshal([]byte(dedupeYAMLSections(normalizeRuntimeConfigYAML(string(data)))), &values); err != nil {
		return nil, errors.New("无法解析机器人运行配置摘要")
	}
	return projectRuntimeBindings(values), nil
}

func projectRuntimeBindings(values map[string]any) *RuntimeBindings {
	bindings := &RuntimeBindings{}
	if login, ok := values["login"].(string); ok && runtimeNamespace.MatchString(login) {
		bindings.Login = login
	}
	if qq, ok := values["qq-bot"].(map[string]any); ok && qq["app_id"] != nil {
		id := fmt.Sprint(qq["app_id"])
		if numericAppID.MatchString(id) {
			bindings.QQAppID = id
		}
	}
	for namespace, value := range values {
		if !runtimeNamespace.MatchString(namespace) {
			continue
		}
		config, _ := value.(map[string]any)
		backend, _ := config["backend"].(map[string]any)
		raw, _ := backend["api_url"].(string)
		endpoint, err := url.Parse(strings.TrimSpace(raw))
		if err != nil || endpoint.Hostname() == "" || (endpoint.Scheme != "https" && endpoint.Scheme != "http") {
			continue
		}
		entry := RuntimeBackend{Namespace: namespace, Origin: endpoint.Scheme + "://" + endpoint.Host}
		if channelMode, ok := backend["channel_mode"].(bool); ok {
			entry.ChannelMode = &channelMode
		}
		bindings.Backends = append(bindings.Backends, entry)
	}
	sort.Slice(bindings.Backends, func(i, j int) bool { return bindings.Backends[i].Namespace < bindings.Backends[j].Namespace })
	return bindings
}
