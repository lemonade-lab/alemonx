package robot

import (
	"archive/zip"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"time"
)

const TransferLimit int64 = 256 << 20
const maxFiles = 12000

var archiveID = regexp.MustCompile("^[a-f0-9]{32}$")
var importName = regexp.MustCompile("^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")

type Backup struct {
	ID      string `json:"id"`
	Created int64  `json:"created"`
	Size    int64  `json:"size"`
	Files   int    `json:"files"`
	Skipped int    `json:"skipped"`
	Reason  string `json:"reason"`
}
type transferManifest struct {
	Version     int               `json:"version"`
	Backup      Backup            `json:"backup"`
	Environment RuntimeVersions   `json:"environment"`
	Packages    map[string]string `json:"packages"`
	Checksums   map[string]string `json:"checksums"`
}

func backupDirectory(root string) (string, error) {
	project, err := projectPath(root)
	if err != nil {
		return "", err
	}
	project, err = filepath.EvalSymlinks(project)
	if err != nil {
		return "", err
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(home, ".alemonjs", "backups", fmt.Sprintf("%x", sha256.Sum256([]byte(project)))), nil
}
func excluded(part string) bool {
	part = strings.ToLower(part)
	switch part {
	case "node_modules", ".git", ".svn", ".hg", ".ssh", ".npmrc", ".netrc", ".pm2", ".alemonjs", ".cache", "logs", "coverage", ".ds_store", "__macosx", ".pnpm-store":
		return true
	}
	for _, suffix := range []string{".log", ".sock", ".pid", ".sqlite", ".sqlite3", ".db", ".db-wal", ".db-shm", ".sqlite-wal", ".sqlite-shm", ".alx.zip"} {
		if strings.HasSuffix(part, suffix) {
			return true
		}
	}
	return false
}
func portablePath(path string) bool {
	if !fs.ValidPath(path) || path == "." || len(path) > 1024 || strings.ContainsAny(path, "\\:\x00\r\n") || !filepath.IsLocal(path) {
		return false
	}
	for _, part := range strings.Split(path, "/") {
		if excluded(part) || strings.TrimRight(part, " .") != part {
			return false
		}
	}
	return true
}
func (m Manager) CreateBackup(ctx context.Context, root, reason string) (Backup, error) {
	var out Backup
	dir, e := backupDirectory(root)
	if e != nil {
		return out, e
	}
	if e = os.MkdirAll(dir, 0700); e != nil {
		return out, e
	}
	project, e := filepath.EvalSymlinks(root)
	if e != nil {
		return out, e
	}
	if rel, e := filepath.Rel(project, dir); e == nil && filepath.IsLocal(rel) {
		return out, errors.New("备份目录不能位于机器人项目内")
	}
	var key [16]byte
	if _, e = rand.Read(key[:]); e != nil {
		return out, e
	}
	out = Backup{ID: hex.EncodeToString(key[:]), Created: time.Now().UnixMilli(), Reason: reason}
	file, e := os.CreateTemp(dir, ".creating-")
	if e != nil {
		return out, e
	}
	defer func() { file.Close(); os.Remove(file.Name()) }()
	meta := transferManifest{Version: 1, Checksums: map[string]string{}, Packages: map[string]string{}, Environment: RuntimeVersions{Platform: runtime.GOOS, Arch: runtime.GOARCH}}
	if r, err := m.PluginResources(ctx, root, ""); err == nil {
		meta.Environment = r.RuntimeVersions
	}
	items, e := m.LocalPackages(root)
	if e != nil {
		return out, e
	}
	for _, p := range items {
		if p.Valid {
			meta.Packages[p.Name] = p.Version
		}
	}
	z := zip.NewWriter(file)
	var total int64
	e = filepath.WalkDir(project, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if path == project {
			return nil
		}
		if excluded(entry.Name()) {
			out.Skipped++
			if entry.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.IsDir() {
			return nil
		}
		if !entry.Type().IsRegular() {
			out.Skipped++
			return nil
		}
		rel, err := filepath.Rel(project, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		if !portablePath(rel) {
			return errors.New("文件名不适合跨平台迁移")
		}
		stat, err := entry.Info()
		if err != nil {
			return err
		}
		if out.Files >= maxFiles || stat.Size() > TransferLimit-total {
			return errors.New("迁移包超过 256 MiB 或 12000 个文件，请另行迁移大文件")
		}
		src, err := os.Open(path)
		if err != nil {
			return err
		}
		defer src.Close()
		opened, err := src.Stat()
		if err != nil || !os.SameFile(stat, opened) || !opened.Mode().IsRegular() {
			return errors.New("备份期间文件已变化")
		}
		header := &zip.FileHeader{Name: "project/" + rel, Method: zip.Deflate}
		header.SetMode(stat.Mode().Perm() & 0700)
		dst, err := z.CreateHeader(header)
		if err != nil {
			return err
		}
		sum := sha256.New()
		n, err := io.Copy(io.MultiWriter(dst, sum), io.LimitReader(src, stat.Size()+1))
		after, statErr := src.Stat()
		if err != nil || n != stat.Size() || statErr != nil || !after.ModTime().Equal(stat.ModTime()) {
			return errors.New("备份期间文件发生变化，请重试")
		}
		total += n
		out.Files++
		meta.Checksums[rel] = hex.EncodeToString(sum.Sum(nil))
		return nil
	})
	if e != nil {
		return Backup{}, e
	}
	if meta.Checksums["package.json"] == "" {
		return Backup{}, errors.New("缺少可备份的 package.json")
	}
	meta.Backup = out
	header, e := z.Create("alemonx.json")
	if e != nil {
		return Backup{}, e
	}
	raw, e := json.Marshal(meta)
	if e != nil || len(raw) > 4<<20 {
		return Backup{}, errors.New("迁移清单过大")
	}
	if _, e = header.Write(raw); e != nil {
		return Backup{}, e
	}
	if e = z.Close(); e != nil {
		return Backup{}, e
	}
	if e = file.Sync(); e != nil {
		return Backup{}, e
	}
	stat, e := file.Stat()
	if e != nil || stat.Size() > TransferLimit {
		return Backup{}, errors.New("迁移包过大")
	}
	out.Size = stat.Size()
	if e = file.Close(); e != nil {
		return Backup{}, e
	}
	if e = os.Rename(file.Name(), filepath.Join(dir, out.ID+".alx.zip")); e != nil {
		return Backup{}, e
	}
	return out, nil
}
func OpenBackup(root, id string) (*os.File, error) {
	if !archiveID.MatchString(id) {
		return nil, errors.New("备份编号无效")
	}
	dir, e := backupDirectory(root)
	if e != nil {
		return nil, e
	}
	path := filepath.Join(dir, id+".alx.zip")
	stat, e := os.Lstat(path)
	if e != nil || !stat.Mode().IsRegular() {
		return nil, errors.New("未找到该项目的备份")
	}
	f, e := os.Open(path)
	if e != nil {
		return nil, e
	}
	actual, e := f.Stat()
	if e != nil || !os.SameFile(stat, actual) {
		f.Close()
		return nil, errors.New("备份已变化")
	}
	return f, nil
}
func readTransfer(file *os.File) (*zip.Reader, transferManifest, error) {
	var meta transferManifest
	bad := errors.New("迁移包格式错误或版本不受支持")
	st, err := file.Stat()
	if err != nil || !st.Mode().IsRegular() || st.Size() > TransferLimit {
		return nil, meta, bad
	}
	r, err := zip.NewReader(file, st.Size())
	if err != nil || len(r.File) < 2 || len(r.File) > maxFiles+1 {
		return nil, meta, bad
	}
	manifest, err := r.Open("alemonx.json")
	if err != nil {
		return nil, meta, bad
	}
	defer manifest.Close()
	data, err := io.ReadAll(io.LimitReader(manifest, (4<<20)+1))
	if err != nil || len(data) > 4<<20 || json.Unmarshal(data, &meta) != nil || meta.Version != 1 || meta.Checksums["package.json"] == "" || len(meta.Checksums)+1 != len(r.File) {
		return nil, meta, bad
	}
	meta.Backup.Size = st.Size()
	return r, meta, nil
}
func ListBackups(root string) ([]Backup, error) {
	dir, e := backupDirectory(root)
	if e != nil {
		return nil, e
	}
	entries, e := os.ReadDir(dir)
	if e != nil && !os.IsNotExist(e) {
		return nil, e
	}
	rows := []Backup{}
	for _, entry := range entries {
		id, ok := strings.CutSuffix(entry.Name(), ".alx.zip")
		if !ok {
			continue
		}
		f, e := OpenBackup(root, id)
		if e != nil {
			continue
		}
		_, meta, e := readTransfer(f)
		f.Close()
		if e == nil && meta.Backup.ID == id {
			rows = append(rows, meta.Backup)
		}
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].Created > rows[j].Created })
	return rows, nil
}
func ImportTransfer(ctx context.Context, file *os.File, bots, name string) (string, error) {
	if !importName.MatchString(name) || !filepath.IsLocal(name) {
		return "", errors.New("目录名请使用字母、数字、短横线或下划线")
	}
	r, meta, e := readTransfer(file)
	if e != nil {
		return "", e
	}
	if e = os.MkdirAll(bots, 0700); e != nil {
		return "", e
	}
	dest := filepath.Join(bots, name)
	if e = os.Mkdir(dest, 0700); e != nil {
		return "", errors.New("目标已存在或无法创建，请换一个目录名")
	}
	complete := false
	defer func() {
		if !complete {
			os.RemoveAll(dest)
		}
	}()
	left := TransferLimit
	for _, entry := range r.File {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		if entry.Name == "alemonx.json" {
			continue
		}
		rel, ok := strings.CutPrefix(entry.Name, "project/")
		if !ok || !portablePath(rel) || !entry.Mode().IsRegular() || entry.UncompressedSize64 > uint64(left) || meta.Checksums[rel] == "" {
			return "", errors.New("迁移包包含无效路径、链接或超限文件")
		}
		path := filepath.Join(dest, filepath.FromSlash(rel))
		if e = os.MkdirAll(filepath.Dir(path), 0700); e != nil {
			return "", e
		}
		src, e := entry.Open()
		if e != nil {
			return "", e
		}
		dst, e := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600|entry.Mode().Perm()&0100)
		if e != nil {
			src.Close()
			return "", e
		}
		sum := sha256.New()
		n, e := io.Copy(io.MultiWriter(dst, sum), io.LimitReader(src, left+1))
		src.Close()
		closeErr := dst.Close()
		if e != nil || closeErr != nil || n > left || hex.EncodeToString(sum.Sum(nil)) != meta.Checksums[rel] {
			return "", errors.New("迁移包文件校验失败")
		}
		left -= n
		delete(meta.Checksums, rel)
	}
	data, e := os.ReadFile(filepath.Join(dest, "package.json"))
	var pkg map[string]any
	if len(meta.Checksums) != 0 || e != nil || json.Unmarshal(data, &pkg) != nil || pkg == nil {
		return "", errors.New("清单不完整或 package.json 无效")
	}
	complete = true
	return dest, nil
}
