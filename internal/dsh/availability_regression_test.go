package dsh

import (
	"context"
	"io"
	"testing"
	"time"
)

func TestAvailabilityWriterCancellation(t *testing.T) {
	reader, writer := io.Pipe()
	defer writer.Close()
	r := &Runtime{stdin: writer, pending: map[uint64]chan response{}}
	ctx, cancel := context.WithTimeout(context.Background(), 40*time.Millisecond)
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- r.Call(ctx, "test", nil, nil) }()
	select {
	case <-done:
		reader.Close()
	case <-time.After(300 * time.Millisecond):
		reader.Close()
		<-done
		t.Error("RPC still blocked after 300ms with 40ms deadline")
	}
}

func TestAvailabilityCancelledWaiterLeavesActiveWriterAlone(t *testing.T) {
	reader, writer := io.Pipe()
	defer reader.Close()
	defer writer.Close()
	r := &Runtime{stdin: writer, pending: map[uint64]chan response{}}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	first := make(chan error, 1)
	go func() { first <- r.Call(ctx, "write", nil, nil) }()
	until := time.Now().Add(2 * time.Second)
	for {
		r.mu.Lock()
		writing := len(r.pending) > 0
		r.mu.Unlock()
		if writing {
			break
		}
		if time.Now().After(until) {
			t.Fatal("writer not scheduled")
		}
		time.Sleep(time.Millisecond)
	}
	second, finish := context.WithTimeout(context.Background(), 25*time.Millisecond)
	defer finish()
	if err := r.Call(second, "queued", nil, nil); err != context.DeadlineExceeded {
		t.Fatal(err)
	}
	r.mu.Lock()
	same := r.stdin == writer && len(r.pending) == 1
	r.mu.Unlock()
	if !same {
		t.Fatal("waiting call cancelled active writer")
	}
	cancel()
	select {
	case err := <-first:
		if err != context.Canceled {
			t.Fatal(err)
		}
	case <-time.After(time.Second):
		t.Fatal("cancelled writer did not stop")
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if len(r.pending) != 0 {
		t.Fatal("orphaned RPC")
	}
}
