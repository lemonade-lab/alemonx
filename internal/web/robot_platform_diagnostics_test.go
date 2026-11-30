package web

import (
	"testing"
	"time"

	"alemonx/internal/robot"
)

func TestBackgroundPlatformReadyNeedsCurrentRuntimeEvidence(t *testing.T) {
	started := time.Unix(1760000000, 0)
	ready := started.Add(10 * time.Second)
	observed := backgroundPlatformObservation{runStartedAt: started, readyAt: ready}
	firstBoot := started.Add(time.Second)
	newBoot := ready.Add(time.Second)
	current := robot.DiagnosticPM2Process{ID: 0, PID: 321, Status: "online", StartedAt: &firstBoot}
	if got := observedBackgroundPlatform(observed, []robot.DiagnosticPM2Process{current}); got.State != "ready_observed" || got.ObservedAt == nil || !got.ObservedAt.Equal(ready) {
		t.Fatalf("missing observation %+v", got)
	}
	restarted := robot.DiagnosticPM2Process{ID: 0, PID: 322, Status: "online", StartedAt: &newBoot}
	for _, pm2 := range [][]robot.DiagnosticPM2Process{nil, {restarted}, {current, restarted}} {
		if got := observedBackgroundPlatform(observed, pm2); got.State != "unknown" {
			t.Fatalf("reported evidence for an unverified runtime %+v", got)
		}
	}
}
