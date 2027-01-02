package agent

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

type FileSnapshot struct {
	Path         string `json:"path"`
	Exists       bool   `json:"exists"`
	Mode         uint32 `json:"mode"`
	BeforeHash   string `json:"beforeHash"`
	BeforeData   []byte `json:"beforeData,omitempty"`
	AfterDeleted bool   `json:"afterDeleted,omitempty"`
	AfterHash    string `json:"afterHash,omitempty"`
}

type SnapshotStore struct {
	dir string
	mu  sync.Mutex
}

func NewSnapshotStoreAt(dir string) *SnapshotStore { return &SnapshotStore{dir: dir} }
func (s *SnapshotStore) path(id string) string     { return filepath.Join(s.dir, id+".json") }

func (s *SnapshotStore) Capture(id, root, relative string) (FileSnapshot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	clean := filepath.ToSlash(filepath.Clean(relative))
	if filepath.IsAbs(relative) || clean == ".." || strings.HasPrefix(clean, "../") {
		return FileSnapshot{}, fmt.Errorf("快照路径越界：%s", relative)
	}
	path := filepath.Join(root, filepath.FromSlash(relative))
	data, err := os.ReadFile(path)
	snap := FileSnapshot{Path: relative}
	if errors.Is(err, os.ErrNotExist) {
		return snap, nil
	}
	if err != nil {
		return snap, err
	}
	info, err := os.Stat(path)
	if err != nil {
		return snap, err
	}
	snap.Exists = true
	snap.Mode = uint32(info.Mode().Perm())
	snap.BeforeData = data
	snap.BeforeHash = hashBytes(data)
	return snap, nil
}

func (s *SnapshotStore) Save(id string, snapshots []FileSnapshot) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := os.MkdirAll(s.dir, 0700); err != nil {
		return err
	}
	return atomicJSONFile(s.path(id), snapshots)
}

func (s *SnapshotStore) Load(id string) ([]FileSnapshot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var snapshots []FileSnapshot
	if err := readJSONFile(s.path(id), &snapshots); err != nil {
		return nil, err
	}
	return snapshots, nil
}

func (s *SnapshotStore) Rollback(id, root string, force bool) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var snapshots []FileSnapshot
	if err := readJSONFile(s.path(id), &snapshots); err != nil {
		return nil, err
	}
	var conflicts []string
	var changes []FileSnapshot
	for _, snap := range snapshots {
		path, err := rollbackPath(root, snap.Path)
		if err != nil {
			return nil, err
		}
		current, err := os.ReadFile(path)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, err
		}
		exists := err == nil
		// A retry may encounter a file already restored before an interruption.
		if exists == snap.Exists && (!exists || hashBytes(current) == snap.BeforeHash) {
			continue
		}
		matches := snap.AfterDeleted && !exists || !snap.AfterDeleted && exists && snap.AfterHash != "" && hashBytes(current) == snap.AfterHash
		if !matches && !force {
			conflicts = append(conflicts, snap.Path)
		}
		changes = append(changes, snap)
	}
	if len(conflicts) > 0 {
		return conflicts, fmt.Errorf("文件已被外部修改：%v", conflicts)
	}
	for _, snap := range changes {
		path, err := rollbackPath(root, snap.Path)
		if err != nil {
			return nil, err
		}
		if !snap.Exists {
			if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
				return nil, err
			}
			continue
		}
		if err := restoreSnapshotFile(path, snap); err != nil {
			return nil, err
		}
	}
	return nil, nil
}

func hashBytes(data []byte) string { sum := sha256.Sum256(data); return hex.EncodeToString(sum[:]) }

func HashBytes(data []byte) string { return hashBytes(data) }

// Stage beside the destination. A failed write must leave the current file intact.
func restoreSnapshotFile(path string, snap FileSnapshot) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, ".agent-restore-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if err = f.Chmod(os.FileMode(snap.Mode).Perm()); err == nil {
		_, err = f.Write(snap.BeforeData)
	}
	if err == nil {
		err = f.Sync()
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

// A user may have replaced an ancestor with a symlink since capture.
func rollbackPath(root, relative string) (string, error) {
	rel := filepath.FromSlash(relative)
	if !filepath.IsLocal(rel) || filepath.Clean(rel) == "." {
		return "", fmt.Errorf("快照路径越界：%s", relative)
	}
	path := root
	for _, name := range strings.Split(filepath.Clean(rel), string(filepath.Separator)) {
		path = filepath.Join(path, name)
		info, err := os.Lstat(path)
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return "", err
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return "", fmt.Errorf("快照路径已变为符号链接：%s", relative)
		}
	}
	return path, nil
}
