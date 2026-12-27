package web

import (
	_ "embed"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
)

//go:embed browser_requests.js
var browserRequestsRuntime string

var errBrowserAuthRedirect = errors.New("已阻止携带认证信息的跨站或无效重定向。")

const (
	browserAuthHeader   = "X-ALX-Upstream-Authorization"
	browserTargetHeader = "X-ALX-Upstream-Target"
)

// The target marker scopes the transport to one browser mount. It is not
// authentication. Workbench authentication has already run on the original request.
func restoreBrowserAuthorization(h http.Header, token string) {
	values, targets := h.Values(browserAuthHeader), h.Values(browserTargetHeader)
	h.Del("Authorization")
	h.Del(browserAuthHeader)
	h.Del(browserTargetHeader)
	if len(values) == 1 && len(targets) == 1 && targets[0] == token && strings.TrimSpace(values[0]) != "" {
		h.Set("Authorization", values[0])
	}
}

// Fetch and XHR can carry custom headers through redirects. Resolve the
// upstream Location before exposing it to the browser, including ../ paths.
func browserAuthRedirect(resp *http.Response, target *url.URL, prefix string) (string, bool) {
	next, err := resp.Request.URL.Parse(resp.Header.Get("Location"))
	if err != nil || next.User != nil || next.Opaque != "" || next.Scheme != target.Scheme || !strings.EqualFold(next.Host, target.Host) {
		return "", false
	}
	// Browsers normalize escaped dot segments and backslashes differently from net/url.
	if strings.Contains(next.Path, "\\") || strings.HasPrefix(next.Path, "/api/v1/browser/http/") {
		return "", false
	}
	for _, part := range strings.Split(next.Path, "/") {
		if part == "." || part == ".." {
			return "", false
		}
	}
	next.Scheme, next.Host = "", ""
	return prefix + strings.TrimPrefix(next.String(), "/"), true
}

// Robot applications already have a base URL. Resolve relative requests against
// it without mapping them into the separate HTTP browser mount.
func robotAppRequestsScript(token string) string {
	encoded, _ := json.Marshal(token)
	return `<script>(function(){
const mount="` + robotAppMount + `", targetToken=` + string(encoded) + `;
function map(input) {
  return new URL(input instanceof Request ? input.url : input, document.baseURI).href
}
` + browserRequestsRuntime + `
})()</script>`
}
