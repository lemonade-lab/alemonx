package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gofrs/flock"
)

const deliveryLeaseTTL = time.Minute

var ErrStaleDelivery = errors.New("告警回执租约已失效")

// Multiple workbench processes can open the same JSON repository.
// Always lock a stable sibling, since state files are atomically replaced.
func (s *OpsStore) lockDeliveries(ctx context.Context) (func(), error) {
	if err := os.MkdirAll(s.dir, 0700); err != nil {
		return nil, err
	}
	lock := flock.New(filepath.Join(s.dir, ".deliveries.lock"))
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	ok, err := lock.TryLockContext(ctx, 10*time.Millisecond)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("未取得告警队列文件锁")
	}
	return func() { _ = lock.Close() }, nil
}

func (s *OpsStore) Enqueue(delivery AlertDelivery) error {
	release, err := s.lockDeliveries(context.Background())
	if err != nil {
		return err
	}
	defer release()

	if delivery.ID == "" {
		delivery.ID = newID("delivery")
	}
	if delivery.Status == "" {
		delivery.Status = "pending"
	}
	if delivery.NextAttempt.IsZero() {
		delivery.NextAttempt = time.Now()
	}
	delivery.Updated = time.Now()
	path := filepath.Join(s.dir, "alert-delivery-"+delivery.ID+".json")
	if _, err := os.Stat(path); err == nil {
		return nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return atomicJSONFile(path, delivery)
}

func (s *OpsStore) ClaimDue(ctx context.Context, limit int) ([]AlertDelivery, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = 50
	}
	release, err := s.lockDeliveries(ctx)
	if err != nil {
		return nil, err
	}
	defer release()
	entries, err := os.ReadDir(s.dir)
	if errors.Is(err, os.ErrNotExist) {
		return []AlertDelivery{}, nil
	}
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	var out []AlertDelivery
	for _, entry := range entries {
		if len(out) >= limit || entry.IsDir() || !strings.HasPrefix(entry.Name(), "alert-delivery-") {
			continue
		}
		var item AlertDelivery
		if readJSONFile(filepath.Join(s.dir, entry.Name()), &item) == nil && item.Status != "acked" && item.Status != "failed_permanent" && !item.NextAttempt.After(now) {
			// A second worker must not claim an in-flight delivery. Treat a stale
			// sending record as abandoned after one minute so a crashed worker
			// cannot strand an alert forever.
			if item.Status == "sending" && item.Updated.After(now.Add(-deliveryLeaseTTL)) {
				continue
			}
			item.Lease = newID("lease")
			item.Status, item.Updated = "sending", now
			if err := atomicJSONFile(filepath.Join(s.dir, entry.Name()), item); err != nil {
				return out, err
			}
			out = append(out, item)
		}
	}
	return out, nil
}

func (s *OpsStore) updateDelivery(id, lease string, update func(*AlertDelivery)) error {
	release, err := s.lockDeliveries(context.Background())
	if err != nil {
		return err
	}
	defer release()
	path := filepath.Join(s.dir, "alert-delivery-"+id+".json")
	var item AlertDelivery
	if err := readJSONFile(path, &item); err != nil {
		return err
	}
	if lease == "" || item.Lease != lease || item.Status != "sending" || time.Since(item.Updated) >= deliveryLeaseTTL {
		return ErrStaleDelivery
	}
	update(&item)
	return atomicJSONFile(path, item)
}

func (s *SQLiteOpsRepository) Enqueue(delivery AlertDelivery) error {
	if delivery.ID == "" {
		delivery.ID = newID("delivery")
	}
	if delivery.Status == "" {
		delivery.Status = "pending"
	}
	if delivery.NextAttempt.IsZero() {
		delivery.NextAttempt = time.Now()
	}
	delivery.Updated = time.Now()
	payload, err := json.Marshal(delivery)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err = s.db.Exec(`INSERT INTO alert_deliveries(id,payload,status,next_attempt,updated) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING`, delivery.ID, string(payload), delivery.Status, delivery.NextAttempt.Format(time.RFC3339Nano), delivery.Updated.Format(time.RFC3339Nano))
	return err
}

func (s *SQLiteOpsRepository) ClaimDue(ctx context.Context, limit int) ([]AlertDelivery, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = 50
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UTC()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	rows, err := tx.QueryContext(ctx, `SELECT id,payload FROM alert_deliveries
 WHERE (status IN ('pending','failed') AND julianday(next_attempt)<=julianday(?))
 OR (status='sending' AND julianday(updated)<=julianday(?))
 ORDER BY julianday(next_attempt), id LIMIT ?`, now.Format(time.RFC3339Nano), now.Add(-deliveryLeaseTTL).Format(time.RFC3339Nano), limit)
	if err != nil {
		_ = tx.Rollback()
		return nil, err
	}
	defer rows.Close()
	var out []AlertDelivery
	for rows.Next() {
		var id, payload string
		if err := rows.Scan(&id, &payload); err != nil {
			_ = tx.Rollback()
			return nil, err
		}
		var item AlertDelivery
		if json.Unmarshal([]byte(payload), &item) != nil {
			continue
		}
		item.Lease = newID("lease")
		item.Status, item.Updated = "sending", now
		updated, err := json.Marshal(item)
		if err != nil {
			_ = tx.Rollback()
			return nil, err
		}
		res, err := tx.ExecContext(ctx, `UPDATE alert_deliveries SET payload=?,status=?,updated=?
 WHERE id=? AND payload=? AND status IN ('pending','failed','sending')`, string(updated), item.Status, now.Format(time.RFC3339Nano), id, payload)
		if err != nil {
			_ = tx.Rollback()
			return nil, err
		}
		n, err := res.RowsAffected()
		if err != nil {
			_ = tx.Rollback()
			return nil, err
		}
		if n == 1 {
			out = append(out, item)
		}
	}
	if err := rows.Err(); err != nil {
		_ = tx.Rollback()
		return nil, err
	}
	return out, tx.Commit()
}

func (s *OpsStore) Ack(id, lease string) error {
	return s.updateDelivery(id, lease, func(item *AlertDelivery) { item.Status, item.Updated = "acked", time.Now() })
}

func (s *OpsStore) Fail(id, lease string, nextAttempt time.Time, reason string) error {
	return s.updateDelivery(id, lease, func(item *AlertDelivery) {
		item.Attempts++
		item.Status, item.NextAttempt, item.LastError, item.Updated = "failed", nextAttempt, reason, time.Now()
		if nextAttempt.After(time.Now().Add(50 * 365 * 24 * time.Hour)) {
			item.Status = "failed_permanent"
		}
	})
}

func (s *SQLiteOpsRepository) Ack(id, lease string) error {
	return s.updateDelivery(id, lease, func(item *AlertDelivery) { item.Status, item.Updated = "acked", time.Now() })
}

func (s *SQLiteOpsRepository) Fail(id, lease string, nextAttempt time.Time, reason string) error {
	return s.updateDelivery(id, lease, func(item *AlertDelivery) {
		item.Attempts++
		item.Status, item.NextAttempt, item.LastError, item.Updated = "failed", nextAttempt, reason, time.Now()
		if nextAttempt.After(time.Now().Add(50 * 365 * 24 * time.Hour)) {
			item.Status = "failed_permanent"
		}
	})
}

func (s *SQLiteOpsRepository) updateDelivery(id, lease string, update func(*AlertDelivery)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	var payload string
	if err := s.db.QueryRow(`SELECT payload FROM alert_deliveries WHERE id=?`, id).Scan(&payload); err != nil {
		return err
	}
	var item AlertDelivery
	if err := json.Unmarshal([]byte(payload), &item); err != nil {
		return err
	}
	if lease == "" || item.Lease != lease || item.Status != "sending" || time.Since(item.Updated) >= deliveryLeaseTTL {
		return ErrStaleDelivery
	}
	update(&item)
	b, err := json.Marshal(item)
	if err != nil {
		return err
	}
	res, err := s.db.Exec(`UPDATE alert_deliveries SET payload=?,status=?,next_attempt=?,updated=? WHERE id=? AND status='sending' AND payload=?`, string(b), item.Status, item.NextAttempt.Format(time.RFC3339Nano), item.Updated.Format(time.RFC3339Nano), id, payload)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err == nil && n != 1 {
		return ErrStaleDelivery
	}
	return err
}

var _ AlertQueue = (*OpsStore)(nil)
var _ AlertQueue = (*SQLiteOpsRepository)(nil)

// Record intermediate successes under the same lease as the final receipt.
func markSinkDelivered(key string) func(*AlertDelivery) {
	return func(item *AlertDelivery) {
		if item.Delivered == nil {
			item.Delivered = map[string]bool{}
		}
		item.Delivered[key] = true
		item.Updated = time.Now()
	}
}

func (s *OpsStore) RecordSink(id, lease, key string) error {
	return s.updateDelivery(id, lease, markSinkDelivered(key))
}

func (s *SQLiteOpsRepository) RecordSink(id, lease, key string) error {
	return s.updateDelivery(id, lease, markSinkDelivered(key))
}
