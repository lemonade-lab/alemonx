package project

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"time"
)

// Checkpoints are private to this workbench and account. Never trust a
// marker in an existing project or accept a resume directory from the client.
type checkpoint struct {
	scope, path      string
	config, manifest [32]byte
	dir              os.FileInfo
	saved            time.Time
	installed        bool
	extensions, git  int
}

type Progress struct {
	Stage  string `json:"stage"`
	Detail string `json:"detail"`
}

func (c *Creator) remember(cp checkpoint) string {
	data, err := os.ReadFile(filepath.Join(cp.path, "package.json"))
	if err != nil {
		return ""
	}
	cp.manifest = sha256.Sum256(data)
	cp.saved = time.Now()
	var id [24]byte
	if _, err = rand.Read(id[:]); err != nil {
		return ""
	}
	token := hex.EncodeToString(id[:])
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.pending == nil {
		c.pending = map[string]checkpoint{}
	}
	for key, item := range c.pending {
		if time.Since(item.saved) > 24*time.Hour {
			delete(c.pending, key)
		}
	}
	c.pending[token] = cp
	return token
}

func (c *Creator) take(token, scope, path string, config Config) (checkpoint, error) {
	raw, _ := json.Marshal(config)
	key := sha256.Sum256(raw)
	if token == "" {
		return checkpoint{scope: scope, path: path, config: key}, nil
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	cp, ok := c.pending[token]
	if !ok || cp.scope != scope || time.Since(cp.saved) > 24*time.Hour {
		return checkpoint{}, errors.New("续装记录已失效，请在管理页导入原项目检查依赖")
	}
	if cp.path != path || cp.config != key {
		return checkpoint{}, errors.New("安装选项已变化，请恢复原选项后续装")
	}
	dir, err := os.Lstat(path)
	if err != nil || !dir.IsDir() || !os.SameFile(cp.dir, dir) {
		return checkpoint{}, errors.New("原项目目录已变更，已停止续装")
	}
	file := filepath.Join(path, "package.json")
	stat, err := os.Lstat(file)
	if err != nil || !stat.Mode().IsRegular() {
		return checkpoint{}, errors.New("原项目清单不可用，已停止续装")
	}
	data, err := os.ReadFile(file)
	if err != nil || sha256.Sum256(data) != cp.manifest {
		return checkpoint{}, errors.New("项目依赖配置已变更，请在管理页检查，未覆盖已有文件")
	}
	delete(c.pending, token)
	return cp, nil
}

// Send only known package-manager stages, never registry URLs or raw credentials.
type installOutput struct {
	buffer bytes.Buffer
	last   string
	notify func(string)
}

func (o *installOutput) Write(data []byte) (int, error) {
	for _, stage := range []struct{ match, label string }{
		{"Resolving packages", "解析依赖版本"}, {"Fetching packages", "下载依赖"}, {"Linking dependencies", "关联依赖"}, {"Building fresh packages", "构建依赖"}, {"Saved lockfile", "保存依赖锁文件"},
	} {
		if bytes.Contains(data, []byte(stage.match)) && o.last != stage.label {
			o.last = stage.label
			o.notify(o.last)
		}
	}
	return o.buffer.Write(data)
}

func (c *Creator) ResumePath(token, scope string) string {
	c.mu.Lock()
	defer c.mu.Unlock()
	cp, found := c.pending[token]
	if !found || scope != cp.scope || time.Since(cp.saved) > 24*time.Hour {
		return ""
	}
	return cp.path
}
