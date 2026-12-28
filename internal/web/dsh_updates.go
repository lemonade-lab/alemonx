package web

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"alemonx/internal/dsh"
	"golang.org/x/mod/semver"
)

// Only check metadata. The application updater owns the verified, platform-specific
// archive, including its workspace and approval plugins.
func checkDSHUpdate(w http.ResponseWriter, r *http.Request) {
	client := &http.Client{Timeout: 10 * time.Second}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, "https://registry.npmjs.org/@deepseek-ai%2fdsh/latest", nil)
	if err != nil {
		writeError(w, 500, "无法创建版本查询")
		return
	}
	resp, err := client.Do(req)
	if err != nil {
		writeError(w, 502, "无法连接 npm，请检查网络后重试")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		writeError(w, 502, fmt.Sprintf("npm 返回 HTTP %d", resp.StatusCode))
		return
	}
	var pkg struct{ Name, Version string }
	if json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&pkg) != nil || pkg.Name != "@deepseek-ai/dsh" || !semver.IsValid("v"+pkg.Version) {
		writeError(w, 502, "DSH 版本信息无效")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, 200, map[string]any{"latest": pkg.Version, "available": semver.Compare("v"+pkg.Version, "v"+dsh.Version) > 0})
}
