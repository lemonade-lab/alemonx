package web

import (
	"testing"
	"time"
)

func TestAvailabilitySlowReconnect(t *testing.T) {
	g := newEventGateway()
	c := g.subscribe()
	defer g.unsubscribe(c)
	for i := 1; i <= cap(c)+1; i++ {
		g.publish(eventEnvelope{ID: int64(i), Topic: "robot"})
	}
	for range cap(c) {
		select {
		case _, open := <-c:
			if !open {
				return
			}
		case <-time.After(200 * time.Millisecond):
			t.Fatal("subscriber stuck while draining")
		}
	}
	g.publish(eventEnvelope{ID: 100, Topic: "robot"})

	select {
	case _, ok := <-c:
		if ok {
			t.Fatal("stale connection accepted a live frame after overflow")
		}
	case <-time.After(time.Millisecond * 50):
		t.Error("unsubscribed without notifying receiver")
	}
}
