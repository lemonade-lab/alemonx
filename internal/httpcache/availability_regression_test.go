package httpcache

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestAvailabilityCache(t *testing.T) {
	var status atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/large" {
			w.Write(bytes.Repeat([]byte("x"), (8<<20)+1))
			return
		}
		w.WriteHeader(int(status.Load()))
		w.Write([]byte("public-v1"))
	}))
	defer server.Close()
	status.Store(200)
	got, err := Get(server.Client(), server.URL+"/large", time.Hour)
	if err == nil && len(got.Body) != (8<<20)+1 {
		t.Error("8MiB+1 truncated and reported success")
	}
	_, err = Get(server.Client(), server.URL, 0)
	if err != nil {
		t.Fatal(err)
	}
	status.Store(404)
	got, err = Get(server.Client(), server.URL, 0)
	if err == nil && got.Status == 200 {
		t.Error("404 served as stale 200")
	}
}

func TestAvailabilityTemporaryAndPermanentFailures(t *testing.T) {
	var status atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(int(status.Load()))
		w.Write([]byte("payload"))
	}))
	defer server.Close()
	for _, code := range []int{401, 403, 404, 410, 429, 502} {
		status.Store(200)
		url := server.URL + "/" + http.StatusText(code)
		if _, err := Get(server.Client(), url, 0); err != nil {
			t.Fatal(err)
		}
		status.Store(int32(code))
		got, err := Get(server.Client(), url, 0)
		if code == 502 || code == 429 {
			if err != nil || !got.Stale || got.Status != 200 {
				t.Fatalf("transient %d: %v", code, err)
			}
		} else {
			if err == nil || got.Status != code || got.Stale {
				t.Errorf("permanent %d: %v", code, err)
			}
			status.Store(503)
			if _, err := Get(server.Client(), url, 0); err == nil {
				t.Fatal("reused invalidated entry")
			}
		}
	}
	status.Store(200)
	if _, err := Get(server.Client(), server.URL, -2*time.Hour); err != nil {
		t.Fatal(err)
	}
	status.Store(503)
	if got, err := Get(server.Client(), server.URL, 0); err == nil || got.Stale {
		t.Error("unbounded stale fallback")
	}
}
