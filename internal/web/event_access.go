package web

import (
	"net/http"
	"os"
	"strings"
	"time"

	"alemonx/internal/agent"
)

func (s *server) eventActor(r *http.Request) (string, string) {
	if s != nil && s.auth != nil {
		if status, err := s.auth.Status(s.authToken(r)); err == nil {
			if status.Enabled && !status.Authenticated {
				// Once local authentication is enabled, compatibility headers
				// must never be allowed to forge an operator identity.
				return "anonymous", "viewer"
			}
			if status.Authenticated {
				return status.Account, "admin"
			}
		}
	}
	if strings.EqualFold(strings.TrimSpace(os.Getenv("ALX_DEPLOYMENT")), "production") {
		return "anonymous", "viewer"
	}
	actor, role := strings.TrimSpace(r.Header.Get("X-Operator")), strings.ToLower(strings.TrimSpace(r.Header.Get("X-Role")))
	if actor == "" {
		actor = "system"
	}
	if role == "" {
		role = "admin"
	} // backwards-compatible local API
	return actor, role
}

func eventRoleLevel(role string) int {
	switch role {
	case "viewer":
		return 1
	case "operator":
		return 2
	case "approver":
		return 3
	case "admin":
		return 4
	default:
		return 0
	}
}

func (s *server) requireEventRole(w http.ResponseWriter, r *http.Request, required, action, resource string) bool {
	actor, role := s.eventActor(r)
	if eventRoleLevel(role) < eventRoleLevel(required) {
		_ = s.opsStore.AppendAudit(agent.AuditEntry{Actor: actor, Role: role, Action: action, Resource: resource, Result: "denied", Reason: "权限不足", Created: time.Now()})
		writeError(w, http.StatusForbidden, "事件访问权限不足")
		return false
	}
	_ = s.opsStore.AppendAudit(agent.AuditEntry{Actor: actor, Role: role, Action: action, Resource: resource, Result: "accepted", Created: time.Now()})
	return true
}
