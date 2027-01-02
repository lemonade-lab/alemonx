package agent

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// TaskStatus is the durable lifecycle state of a background Agent task.
type TaskStatus string

const (
	TaskQueued      TaskStatus = "queued"
	TaskPlanPending TaskStatus = "plan_pending"
	TaskRunning     TaskStatus = "running"
	TaskPaused      TaskStatus = "paused"
	TaskFailed      TaskStatus = "failed"
	TaskCompleted   TaskStatus = "completed"
	TaskCancelled   TaskStatus = "cancelled"
	TaskRolledBack  TaskStatus = "rolled_back"
)

type AgentTask struct {
	ID                  string      `json:"id"`
	IdempotencyKey      string      `json:"idempotencyKey,omitempty"`
	SessionID           string      `json:"sessionId"`
	GoalID              string      `json:"goalId,omitempty"`
	Root                string      `json:"root"`
	Provider            string      `json:"provider"`
	Model               string      `json:"model"`
	Access              string      `json:"access"`
	Status              TaskStatus  `json:"status"`
	Turn                int         `json:"turn"`
	LastError           string      `json:"lastError,omitempty"`
	Created             time.Time   `json:"created"`
	Updated             time.Time   `json:"updated"`
	Plan                TaskPlan    `json:"plan"`
	Isolation           string      `json:"isolation,omitempty"`
	WorktreeRoot        string      `json:"worktreeRoot,omitempty"`
	VerificationCommand string      `json:"verificationCommand,omitempty"`
	Report              *TaskReport `json:"report,omitempty"`
}

type TaskPlan struct {
	Goal        string     `json:"goal"`
	Completion  string     `json:"completion"`
	Steps       []PlanStep `json:"steps"`
	CurrentStep int        `json:"currentStep"`
	Approved    bool       `json:"approved"`
}

type PlanStep struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Status      string `json:"status"`
	Attempts    int    `json:"attempts"`
	Result      string `json:"result,omitempty"`
}

var validPlanStatuses = map[string]bool{"pending": true, "running": true, "verifying": true, "completed": true, "failed": true, "skipped": true}

func ValidateTaskPlan(plan TaskPlan) error {
	if strings.TrimSpace(plan.Goal) == "" || strings.TrimSpace(plan.Completion) == "" {
		return errors.New("计划必须包含目标和完成条件")
	}
	if len(plan.Steps) == 0 {
		return errors.New("计划至少需要一个步骤")
	}
	if plan.CurrentStep < 0 || plan.CurrentStep >= len(plan.Steps) {
		return errors.New("当前步骤无效")
	}
	seen := map[string]bool{}
	for _, step := range plan.Steps {
		if step.ID == "" || seen[step.ID] {
			return errors.New("步骤 ID 必须唯一且非空")
		}
		if !validPlanStatuses[step.Status] {
			return fmt.Errorf("步骤状态无效：%s", step.Status)
		}
		seen[step.ID] = true
	}
	return nil
}

type AgentCheckpoint struct {
	Version      int          `json:"version"`
	TaskID       string       `json:"taskId"`
	SessionID    string       `json:"sessionId"`
	Root         string       `json:"root"`
	Provider     string       `json:"provider"`
	Model        string       `json:"model"`
	Messages     []Message    `json:"messages"`
	SystemPrompt string       `json:"systemPrompt"`
	Turn         int          `json:"turn"`
	Status       TaskStatus   `json:"status"`
	LastError    string       `json:"lastError,omitempty"`
	Updated      time.Time    `json:"updated"`
	Plan         TaskPlan     `json:"plan"`
	LastAction   string       `json:"lastAction,omitempty"`
	IndexVersion string       `json:"indexVersion,omitempty"`
	WorktreeRoot string       `json:"worktreeRoot,omitempty"`
	Report       *TaskReport  `json:"report,omitempty"`
	Context      ContextState `json:"context,omitempty"`
}

type ContextState struct {
	Goal          string   `json:"goal,omitempty"`
	Constraints   []string `json:"constraints,omitempty"`
	Decisions     []string `json:"decisions,omitempty"`
	ModifiedFiles []string `json:"modifiedFiles,omitempty"`
	Validation    []string `json:"validation,omitempty"`
	Failures      []string `json:"failures,omitempty"`
	Summary       string   `json:"summary,omitempty"`
}

type TaskReport struct {
	Goal           string       `json:"goal"`
	Plan           TaskPlan     `json:"plan"`
	ModifiedFiles  []string     `json:"modifiedFiles,omitempty"`
	Validation     []string     `json:"validation,omitempty"`
	Diff           string       `json:"diff,omitempty"`
	Reviewer       ReviewResult `json:"reviewer"`
	Summary        string       `json:"summary"`
	RollbackTaskID string       `json:"rollbackTaskId,omitempty"`
	GeneratedAt    time.Time    `json:"generatedAt"`
}

// TaskStore is a small atomic on-disk store. It deliberately stores no API
// credentials; callers provide those again when resolving a provider.
type TaskStore struct {
	logs     sync.Map
	appendMu sync.Mutex
	dir      string
	mu       sync.Mutex
}

func NewTaskStore() (*TaskStore, error) {
	config, err := os.UserConfigDir()
	if err != nil {
		return nil, err
	}
	return &TaskStore{dir: filepath.Join(config, "alemonjs", "alx-agent", "tasks")}, nil
}

func NewTaskStoreAt(dir string) *TaskStore     { return &TaskStore{dir: dir} }
func (s *TaskStore) TasksDir() string          { return s.dir }
func (s *TaskStore) taskDir(id string) string  { return filepath.Join(s.dir, id) }
func (s *TaskStore) taskPath(id string) string { return filepath.Join(s.taskDir(id), "task.json") }
func (s *TaskStore) checkpointPath(id string) string {
	return filepath.Join(s.taskDir(id), "checkpoint.json")
}
func (s *TaskStore) reportPath(id string) string { return filepath.Join(s.taskDir(id), "report.json") }
func (s *TaskStore) eventsPath(id string) string { return filepath.Join(s.taskDir(id), "events.jsonl") }

func (s *TaskStore) SaveTask(task AgentTask) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.atomicJSON(s.taskPath(task.ID), task)
}

func (s *TaskStore) LoadTask(id string) (AgentTask, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var task AgentTask
	if err := readJSON(s.taskPath(id), &task); err != nil {
		return task, err
	}
	return task, nil
}

func (s *TaskStore) ListTasks() ([]AgentTask, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entries, err := os.ReadDir(s.dir)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var tasks []AgentTask
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		var task AgentTask
		if err := readJSONFile(filepath.Join(s.dir, entry.Name(), "task.json"), &task); err == nil {
			tasks = append(tasks, task)
		}
	}
	return tasks, nil
}

func (s *TaskStore) SaveCheckpoint(cp AgentCheckpoint) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if cp.Version == 0 {
		cp.Version = 1
	}
	return s.atomicJSON(s.checkpointPath(cp.TaskID), cp)
}

func (s *TaskStore) LoadCheckpoint(id string) (AgentCheckpoint, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var cp AgentCheckpoint
	if err := readJSON(s.checkpointPath(id), &cp); err != nil {
		return cp, err
	}
	if cp.Version > 1 {
		return cp, fmt.Errorf("不支持的 checkpoint 版本：%d", cp.Version)
	}
	if cp.Version == 0 {
		cp.Version = 1
		if cp.Plan.CurrentStep < 0 {
			cp.Plan.CurrentStep = 0
		}
	}
	return cp, nil
}

func (s *TaskStore) SaveReport(report TaskReport, taskID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.atomicJSON(s.reportPath(taskID), report)
}

func (s *TaskStore) LoadReport(taskID string) (TaskReport, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var report TaskReport
	err := readJSONFile(s.reportPath(taskID), &report)
	return report, err
}

// Keep one seek point per block. A tail read skips at most 127 extra records.
const eventStride = 128

type eventLog struct {
	sync.Mutex
	offsets     []int64
	checkpoints []int64
	size        int64
	count       int64
	last        int64
}

func (s *TaskStore) eventLog(id string) *eventLog {
	if l, ok := s.logs.Load(id); ok {
		return l.(*eventLog)
	}
	l, _ := s.logs.LoadOrStore(id, &eventLog{offsets: []int64{0}})
	return l.(*eventLog)
}

func (l *eventLog) end() int64 { return l.size }

func (l *eventLog) index(data []byte) {
	for len(data) > 0 {
		n := bytes.IndexByte(data, '\n')
		if n < 0 {
			n = len(data) - 1
		}
		var header struct{ ID int64 }
		if json.Unmarshal(data[:n+1], &header) == nil && header.ID > l.last {
			l.last = header.ID
		}
		l.size += int64(n + 1)
		l.count++
		if l.count%eventStride == 0 {
			l.offsets = append(l.offsets, l.size)
			l.checkpoints = append(l.checkpoints, l.last)
		}
		data = data[n+1:]
	}
}

func (l *eventLog) refresh(path string) error {
	info, err := os.Stat(path)
	if errors.Is(err, os.ErrNotExist) || (err == nil && info.Size() < l.end()) {
		l.offsets = []int64{0}
		l.checkpoints = nil
		l.last, l.size, l.count = 0, 0, 0
		if err != nil {
			return nil
		}
	}
	if err != nil {
		return err
	}
	if info.Size() == l.end() {
		return nil
	}
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err = f.Seek(l.end(), io.SeekStart); err != nil {
		return err
	}
	reader := bufio.NewReader(f)
	for {
		line, readErr := reader.ReadBytes('\n')
		if readErr != nil && !errors.Is(readErr, io.EOF) {
			return readErr
		}
		if len(line) == 0 {
			return nil
		}
		var record struct{ ID int64 }
		if !json.Valid(line) {
			if readErr != io.EOF {
				return fmt.Errorf("损坏的事件记录，偏移 %d", l.end())
			}
			// Preserve the incomplete bytes before shortening the original file.
			backup, err := os.CreateTemp(filepath.Dir(path), "events.partial-*")
			if err != nil {
				return err
			}
			if _, err = backup.Write(line); err == nil {
				err = backup.Sync()
			}
			if closeErr := backup.Close(); err == nil {
				err = closeErr
			}
			if err != nil {
				return err
			}
			if err = os.Truncate(path, l.end()); err != nil {
				return err
			}
			return nil
		}
		if err := json.Unmarshal(line, &record); err != nil || record.ID <= l.last {
			return fmt.Errorf("事件编号无效，偏移 %d", l.end())
		}
		if readErr == io.EOF {
			out, err := os.OpenFile(path, os.O_WRONLY|os.O_APPEND, 0600)
			if err != nil {
				return err
			}
			_, err = out.Write([]byte{'\n'})
			if closeErr := out.Close(); err == nil {
				err = closeErr
			}
			if err != nil {
				return err
			}
			line = append(line, '\n')
		}
		l.index(line)
		if readErr == io.EOF {
			return nil
		}
	}
}

func (s *TaskStore) AppendEvent(id string, event any) error {
	return s.appendBatch(id, []any{event}, false)
}

func (s *TaskStore) appendBatch(id string, events []any, assign bool) error {
	l := s.eventLog(id)
	l.Lock()
	defer l.Unlock()
	path := s.eventsPath(id)
	if err := l.refresh(path); err != nil {
		return err
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	for i, event := range events {
		if assign {
			e := event.(TaskEvent)
			e.ID = l.last + int64(i) + 1
			event = e
		}
		if err := enc.Encode(event); err != nil {
			return err
		}
	}
	if !assign {
		var header struct{ ID int64 }
		if err := json.Unmarshal(buf.Bytes(), &header); err != nil || header.ID <= l.last {
			return fmt.Errorf("事件编号必须递增，当前编号 %d", l.last)
		}
	}
	if err := os.MkdirAll(s.taskDir(id), 0700); err != nil {
		return err
	}
	// Serialize only the filesystem append. Readers and JSON processing stay per task.
	if err := s.writeLog(path, buf.Bytes(), l.end()); err != nil {
		return err
	}
	l.index(buf.Bytes())
	return nil
}

func (s *TaskStore) writeLog(path string, data []byte, start int64) error {
	s.appendMu.Lock()
	defer s.appendMu.Unlock()
	f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err = f.Write(data); err != nil {
		if rollback := f.Truncate(start); rollback != nil {
			return errors.Join(err, rollback)
		}
		return err
	}
	return nil
}

func (s *TaskStore) ReadEvents(id string, after int64) ([]json.RawMessage, error) {
	l := s.eventLog(id)
	l.Lock()
	defer l.Unlock()
	path := s.eventsPath(id)
	if err := l.refresh(path); err != nil {
		return nil, err
	}
	after = max(after, 0)
	if after >= l.last {
		return nil, nil
	}
	block := sort.Search(len(l.checkpoints), func(i int) bool { return l.checkpoints[i] > after })
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	if _, err = f.Seek(l.offsets[block], io.SeekStart); err != nil {
		return nil, err
	}
	reader := bufio.NewReader(f)
	var out []json.RawMessage
	for {
		line, err := reader.ReadBytes('\n')
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		var header struct{ ID int64 }
		if err = json.Unmarshal(line, &header); err != nil {
			return nil, err
		}
		if header.ID > after {
			out = append(out, bytes.TrimSpace(line))
		}
	}
	return out, nil
}

func (s *TaskStore) LastEventID(id string) int64 {
	l := s.eventLog(id)
	l.Lock()
	defer l.Unlock()
	if l.refresh(s.eventsPath(id)) != nil {
		return 0
	}
	return l.last
}

func (s *TaskStore) atomicJSON(path string, value any) error {
	return atomicJSONFile(path, value)
}

func atomicJSONFile(path string, value any) error {
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	if _, err = f.Write(append(raw, '\n')); err == nil {
		err = f.Sync()
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, path)
}

func readJSON(path string, target any) error {
	return readJSONFile(path, target)
}

func readJSONFile(path string, target any) error {
	raw, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(raw, target); err != nil {
		return fmt.Errorf("读取 %s 失败：%w", filepath.Base(path), err)
	}
	return nil
}
