package mcp

import (
	"errors"
	"net/url"
	"strings"

	"alemonx/internal/packageschema"
	"alemonx/internal/robot"
)

type runtimeConfigView struct {
	robot.PackageConfig
	Configured map[string]bool `json:"configured"`
}

func (s *Server) readPackageRuntimeConfig(root, name string) (string, error) {
	config, err := s.robots.PackageConfig(root, name)
	if errors.Is(err, robot.ErrRuntimeConfigSyntax) {
		return "", robot.ErrRuntimeConfigSyntax
	}
	if err != nil {
		return "", err
	}
	return encodeResult(packageRuntimeConfigView(config))
}

func packageRuntimeConfigView(config robot.PackageConfig) runtimeConfigView {
	configured := make(map[string]bool, len(config.Fields))
	for i := range config.Fields {
		field := &config.Fields[i]
		value, exists := config.Values[field.Name]
		text, isString := value.(string)
		configured[field.Name] = exists && value != nil && (!isString || strings.TrimSpace(text) != "")
		if configCredential(field.Name, field.Type) {
			delete(config.Values, field.Name)
		} else if exists {
			config.Values[field.Name] = publicConfigValue(value, field.Config)
		}
		redactFieldDefault(field)
	}
	return runtimeConfigView{PackageConfig: config, Configured: configured}
}

func redactFieldDefault(field *packageschema.Field) {
	if configCredential(field.Name, field.Type) {
		field.Default = nil
	} else {
		field.Default = publicConfigValue(field.Default, field.Config)
	}
	for _, child := range field.Config {
		if child != nil {
			redactFieldDefault(child)
		}
	}
}

func configCredential(name, kind string) bool {
	key := strings.NewReplacer("_", "", "-", "").Replace(strings.ToLower(name))
	if strings.EqualFold(kind, "password") || key == "cookie" || key == "authorization" || key == "dsn" {
		return true
	}
	for _, marker := range []string{"token", "secret", "password", "passwd", "credential", "privatekey", "apikey"} {
		if strings.Contains(key, marker) {
			return true
		}
	}
	return false
}

func publicConfigValue(value any, fields []*packageschema.Field) any {
	switch typed := value.(type) {
	case map[string]any:
		result := make(map[string]any, len(typed))
		for key, item := range typed {
			kind := ""
			var children []*packageschema.Field
			for _, field := range fields {
				if field != nil && field.Name == key {
					kind, children = field.Type, field.Config
					break
				}
			}
			if !configCredential(key, kind) {
				result[key] = publicConfigValue(item, children)
			}
		}
		return result
	case []any:
		result := make([]any, len(typed))
		for i, item := range typed {
			result[i] = publicConfigValue(item, fields)
		}
		return result
	case string:
		if link, err := url.Parse(strings.TrimSpace(typed)); err == nil && link.Host != "" && (link.Scheme == "http" || link.Scheme == "https") {
			link.User = nil
			link.RawQuery, link.Fragment, link.RawFragment = "", "", ""
			link.ForceQuery = false
			return robot.RedactRuntimeLog(link.String())
		}
		return robot.RedactRuntimeLog(typed)
	default:
		return value
	}
}
