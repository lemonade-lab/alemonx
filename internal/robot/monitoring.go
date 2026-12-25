package robot

import "time"

// Diagnostic projections intentionally exclude archived prompts, decisions and task IDs.
type Monitoring struct {
	Enabled     bool                 `json:"enabled"`
	Running     bool                 `json:"running"`
	Webhook     bool                 `json:"webhook"`
	Unavailable bool                 `json:"unavailable,omitempty"`
	Total       int                  `json:"total"`
	Incidents   []DiagnosticIncident `json:"incidents"`
}

type DiagnosticIncident struct {
	ID          string    `json:"id"`
	Process     string    `json:"process"`
	Fingerprint string    `json:"fingerprint"`
	Severity    string    `json:"severity"`
	Occurrences int       `json:"occurrences"`
	FirstSeen   time.Time `json:"firstSeen"`
	LastSeen    time.Time `json:"lastSeen"`
	Sample      string    `json:"sample"`
	Stack       string    `json:"stack,omitempty"`
	File        string    `json:"file,omitempty"`
	Line        int       `json:"line,omitempty"`
}
