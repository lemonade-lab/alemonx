package web

import "net/http"

var sampleSlots = make(chan struct{}, 2)

func (s *server) journeyHandler(w http.ResponseWriter, r *http.Request) {
	root := r.URL.Query().Get("root")
	if _, err := s.runtimeProjectKey(r, root); err != nil {
		writeError(w, 403, err.Error())
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	switch r.Method {
	case http.MethodGet:
		if r.URL.Query().Get("inspect") == "1" {
			result, err := s.robots.Inspect(root)
			if err != nil {
				writeError(w, 409, err.Error())
				return
			}
			writeJSON(w, 200, result)
			return
		}
		result, err := s.robots.Journey(root)
		if err != nil {
			writeError(w, 409, err.Error())
			return
		}
		writeJSON(w, 200, result)
	case http.MethodPost:
		select {
		case sampleSlots <- struct{}{}:
			defer func() { <-sampleSlots }()
		default:
			writeError(w, 429, "正在处理其他离线样本，请稍后重试")
			return
		}
		reply, err := s.robots.FirstMessage(r.Context(), root)
		if err != nil {
			writeError(w, 400, err.Error())
			return
		}
		writeJSON(w, 200, map[string]string{"reply": reply})
	default:
		writeError(w, 405, "不支持该操作")
	}
}
