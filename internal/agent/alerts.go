package agent

import (
	"alemonx/internal/systemnetwork"
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"
)

type Alert struct {
	ID          string    `json:"id"`
	Severity    string    `json:"severity"`
	Kind        string    `json:"kind"`
	ProjectRoot string    `json:"projectRoot"`
	IncidentID  string    `json:"incidentId,omitempty"`
	Message     string    `json:"message"`
	Fingerprint string    `json:"fingerprint,omitempty"`
	Resolved    bool      `json:"resolved"`
	Timestamp   time.Time `json:"timestamp"`
}

// Stable across attempts even though ownership changes on every claim.
type deliveryKey struct{}

type AlertSink interface {
	Send(context.Context, Alert) error
}

type AlertRecordStore interface {
	SaveAlert(AlertRecord) error
	ListAlerts() ([]AlertRecord, error)
}

type AlertDelivery struct {
	Delivered   map[string]bool `json:"delivered,omitempty"`
	Lease       string          `json:"lease,omitempty"`
	ID          string          `json:"id"`
	Alert       Alert           `json:"alert"`
	Attempts    int             `json:"attempts"`
	NextAttempt time.Time       `json:"nextAttempt"`
	LastError   string          `json:"lastError,omitempty"`
	Status      string          `json:"status"` // pending/sending/acked/failed
	Updated     time.Time       `json:"updated"`
}

type AlertQueue interface {
	RecordSink(id, lease, key string) error
	Enqueue(AlertDelivery) error
	ClaimDue(context.Context, int) ([]AlertDelivery, error)
	Ack(id, lease string) error
	Fail(id, lease string, next time.Time, reason string) error
}

type WebhookAlertSink struct {
	URL    string
	Client *http.Client
	Secret string
}

func (s WebhookAlertSink) Send(ctx context.Context, alert Alert) error {
	if strings.TrimSpace(s.URL) == "" {
		return errors.New("Webhook URL 为空")
	}
	body, err := json.Marshal(alert)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.URL, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if delivery, ok := ctx.Value(deliveryKey{}).(string); ok && delivery != "" {
		hash := sha256.Sum256([]byte(delivery + "\x00" + s.URL))
		req.Header.Set("Idempotency-Key", hex.EncodeToString(hash[:]))
	}
	if s.Secret != "" {
		mac := hmac.New(sha256.New, []byte(s.Secret))
		_, _ = mac.Write(body)
		req.Header.Set("X-ALX-Signature", hex.EncodeToString(mac.Sum(nil)))
	}
	client := s.Client
	if client == nil {
		client = systemnetwork.DefaultClient(0)
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return errors.New("Webhook 返回非成功状态")
	}
	return nil
}

// AlertManager dispatches asynchronously. Record is called synchronously so
// the alert remains auditable even when every external sink is unavailable.
type AlertManager struct {
	Sinks             []AlertSink
	Record            func(Alert) error
	Policies          map[string]AlertPolicy
	mu                sync.Mutex
	lastSent          map[string]time.Time
	OnDeliveryFailure func(Alert, error)
	RetryStore        AlertRecordStore
	Queue             AlertQueue
}

// RetryPending replays delivery failures persisted by the repository. It is
// deliberately best-effort: a sink outage must never block incident or task
// execution, and the failure remains durable for the next poll.
func (m *AlertManager) RetryPending(ctx context.Context) {
	if m == nil || m.RetryStore == nil {
		return
	}
	records, err := m.RetryStore.ListAlerts()
	if err != nil {
		return
	}
	now := time.Now()
	for _, record := range records {
		if record.Status != "delivery_failed" || record.NextAttempt.After(now) {
			continue
		}
		policy := m.Policies[record.Severity]
		maxRetries := policy.MaxRetries
		if maxRetries <= 0 {
			maxRetries = 3
		}
		if record.RetryCount >= maxRetries {
			continue
		}
		_ = m.RetryStore.SaveAlert(func() AlertRecord {
			record.Status = "open"
			record.Updated = now
			return record
		}())
		key := record.Fingerprint
		if key == "" {
			key = record.Kind + "\x00" + record.ProjectRoot + "\x00" + record.Message
		}
		m.mu.Lock()
		if m.lastSent != nil {
			delete(m.lastSent, key)
		}
		m.mu.Unlock()
		m.Notify(ctx, record.Alert)
	}
}

// Never persist webhook endpoints or their credentials in progress keys.
func alertSinkKey(sink AlertSink, index int) string {
	target := fmt.Sprintf("%T/%d", sink, index)
	switch v := sink.(type) {
	case WebhookAlertSink:
		target = v.URL
	case *WebhookAlertSink:
		target = v.URL
	}
	digest := sha256.Sum256([]byte(target))
	return hex.EncodeToString(digest[:])
}

// RetryQueue drains durable deliveries independently from the incident path.
// It is safe to call from a periodic worker and can be interrupted by ctx.
func (m *AlertManager) RetryQueue(ctx context.Context) {
	if m == nil || m.Queue == nil {
		return
	}
	// Lease only work that can start immediately. Bound each send below the
	// one-minute lease and never keep a batch waiting behind a slow sink.
	for i := 0; i < 50 && ctx.Err() == nil; i++ {
		items, err := m.Queue.ClaimDue(ctx, 1)
		if err != nil || len(items) == 0 {
			return
		}
		item := items[0]
		sendCtx, cancel := context.WithTimeout(context.WithValue(ctx, deliveryKey{}, item.ID), 45*time.Second)
		delivered := true
		var deliveryErr error
		for i, sink := range m.Sinks {
			if sink == nil {
				continue
			}
			key := alertSinkKey(sink, i)
			if item.Delivered[key] {
				continue
			}
			if err := sendCtx.Err(); err != nil {
				delivered = false
				deliveryErr = err
				break
			}
			if err := sink.Send(sendCtx, item.Alert); err != nil {
				delivered = false
				deliveryErr = err
				break
			}
			if len(m.Sinks) > 1 {
				if err := m.Queue.RecordSink(item.ID, item.Lease, key); err != nil {
					delivered = false
					deliveryErr = err
					break
				}
			}
		}
		cancel()
		if delivered {
			if err := m.Queue.Ack(item.ID, item.Lease); err != nil {
				continue
			}
			if metrics, ok := m.Queue.(MetricsRepository); ok {
				_ = metrics.Increment("alert_delivery_total", item.Alert.ProjectRoot, item.Alert.Fingerprint, 1)
			}
			continue
		}
		policy := AlertPolicy{MaxRetries: 3, RetryBackoff: time.Minute}
		if configured, ok := m.Policies[item.Alert.Severity]; ok {
			if configured.MaxRetries >= 0 {
				policy.MaxRetries = configured.MaxRetries
			}
			if configured.RetryBackoff > 0 {
				policy.RetryBackoff = configured.RetryBackoff
			}
		}
		// Attempts is persisted by Queue.Fail. A delivery that has exhausted
		// its configured retries is kept for audit but is no longer claimable.
		next := time.Now().Add(policy.RetryBackoff * time.Duration(1<<min(item.Attempts, 6)))
		if item.Attempts+1 >= policy.MaxRetries {
			next = time.Now().Add(100 * 365 * 24 * time.Hour)
		}
		if deliveryErr == nil {
			deliveryErr = errors.New("没有可用告警接收端")
		}
		if err := m.Queue.Fail(item.ID, item.Lease, next, deliveryErr.Error()); err != nil {
			continue
		}
		if metrics, ok := m.Queue.(MetricsRepository); ok {
			_ = metrics.Increment("alert_delivery_failure_total", item.Alert.ProjectRoot, item.Alert.Fingerprint, 1)
		}
	}
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func (m *AlertManager) Notify(ctx context.Context, alert Alert) {
	if alert.ID == "" {
		alert.ID = newID("alert")
	}
	if alert.Timestamp.IsZero() {
		alert.Timestamp = time.Now()
	}
	key := alert.Fingerprint
	if key == "" {
		key = alert.Kind + "\x00" + alert.ProjectRoot + "\x00" + alert.Message
	}
	interval := 5 * time.Minute
	if policy, ok := m.Policies[alert.Severity]; ok && policy.RepeatInterval > 0 {
		interval = policy.RepeatInterval
	}
	m.mu.Lock()
	if m.lastSent == nil {
		m.lastSent = map[string]time.Time{}
	}
	if !alert.Resolved && !alert.Timestamp.IsZero() && time.Since(m.lastSent[key]) < interval {
		m.mu.Unlock()
		return
	}
	m.lastSent[key] = alert.Timestamp
	m.mu.Unlock()
	if m.Record != nil {
		_ = m.Record(alert)
	}
	// Queue is the only delivery path when persistence is available. It makes
	// restarts, retry ownership and duplicate suppression deterministic instead
	// of racing a direct goroutine with RetryPending.
	if m.Queue != nil {
		_ = m.Queue.Enqueue(AlertDelivery{ID: "delivery-" + alert.ID, Alert: alert, NextAttempt: time.Now(), Status: "pending", Updated: time.Now()})
		return
	}
	for _, sink := range m.Sinks {
		if sink == nil {
			continue
		}
		go func(sink AlertSink) {
			policy := AlertPolicy{MaxRetries: 3, RetryBackoff: 100 * time.Millisecond}
			if configured, ok := m.Policies[alert.Severity]; ok {
				if configured.MaxRetries >= 0 {
					policy.MaxRetries = configured.MaxRetries
				}
				if configured.RetryBackoff > 0 {
					policy.RetryBackoff = configured.RetryBackoff
				}
			}
			for attempt := 0; attempt <= policy.MaxRetries; attempt++ {
				if err := sink.Send(ctx, alert); err == nil {
					return
				} else if attempt == policy.MaxRetries {
					if m.OnDeliveryFailure != nil {
						m.OnDeliveryFailure(alert, err)
					}
					if m.Queue != nil {
						_ = m.Queue.Enqueue(AlertDelivery{ID: "delivery-" + alert.ID, Alert: alert, Attempts: attempt + 1, NextAttempt: time.Now().Add(policy.RetryBackoff), LastError: err.Error(), Status: "failed", Updated: time.Now()})
					}
				}
				select {
				case <-ctx.Done():
					return
				case <-time.After(time.Duration(attempt+1) * policy.RetryBackoff):
				}
			}
		}(sink)
	}
}
