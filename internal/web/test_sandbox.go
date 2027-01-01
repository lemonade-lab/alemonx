package web

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"alemonx/internal/workspace"
)

type sandboxPool struct {
	sync.Mutex
	items  map[string]*testSandbox
	closed bool
}
type testSandbox struct {
	ready       chan struct{}
	done        chan struct{}
	cmd         *exec.Cmd
	stdin       io.WriteCloser
	key, secret string
	port, users int
	err         error
	idle        *time.Timer
	epoch       int
}

func (s *server) runtimeProjectKey(r *http.Request, root string) (string, error) {
	path, err := filepath.EvalSymlinks(root)
	if err != nil || !filepath.IsAbs(path) {
		return "", errors.New("机器人目录无效")
	}
	if s.auth == nil {
		return path, nil
	}
	user, err := s.auth.Status(s.authToken(r))
	if err != nil {
		return "", err
	}
	if !user.Enabled {
		return path, nil
	}
	if user.Authenticated {
		list, err := workspace.LoadRobots(s.robotListWorkspace(), user.RobotScope)
		if err == nil {
			for _, p := range list.Projects {
				if workspace.SameRobotPath(root, p.Path) {
					return user.RobotScope + "\x00" + path, nil
				}
			}
		}
	}
	return "", errors.New("无权访问该机器人的测试台")
}

// EOF lets the framework disconnect its client and unlink its private socket.
func (b *testSandbox) stop() {
	_ = b.stdin.Close()
	go func() {
		select {
		case <-b.done:
		case <-time.After(2 * time.Second):
			_ = forceStopManagedProcess(b.cmd)
		}
	}()
}

// The pool owns only processes created here. No PID lookup or port-based stop.
func (p *sandboxPool) expireLocked(b *testSandbox, after time.Duration) {
	if b.idle != nil {
		b.idle.Stop()
	}
	b.epoch++
	epoch := b.epoch
	b.idle = time.AfterFunc(after, func() {
		p.Lock()
		defer p.Unlock()
		if p.items[b.key] == b && b.epoch == epoch && b.users == 0 {
			delete(p.items, b.key)
			b.stop()
		}
	})
}
func (p *sandboxPool) shutdown() {
	p.Lock()
	p.closed = true
	var pending []*testSandbox
	for key, b := range p.items {
		delete(p.items, key)
		if b.idle != nil {
			b.idle.Stop()
		}
		if b.cmd != nil {
			b.stop()
		}
		pending = append(pending, b)
	}
	p.Unlock()
	deadline := time.After(4 * time.Second)
	for _, b := range pending {
		select {
		case <-b.done:
		case <-deadline:
			return
		}
	}
}

func (s *server) startSandbox(ctx context.Context, key, root string) (int, error) {
	p := &s.sandboxes
	p.Lock()
	if p.closed {
		p.Unlock()
		return 0, errors.New("工作台正在关闭")
	}
	if p.items == nil {
		p.items = make(map[string]*testSandbox)
	}
	b := p.items[key]
	if b == nil {
		var id [24]byte
		if _, err := rand.Read(id[:]); err != nil {
			p.Unlock()
			return 0, err
		}
		b = &testSandbox{key: key, secret: hex.EncodeToString(id[:]), ready: make(chan struct{}), done: make(chan struct{})}
		p.items[key] = b
		go s.runSandbox(b, root)
	}
	p.Unlock()
	select {
	case <-ctx.Done():
		return 0, ctx.Err()
	case <-b.ready:
	}
	p.Lock()
	defer p.Unlock()
	if b.err != nil {
		return 0, b.err
	}
	if p.items[key] != b {
		return 0, errors.New("测试实例已结束，请重试")
	}
	if b.users == 0 {
		p.expireLocked(b, 30*time.Second)
	}
	return b.port, nil
}

func (s *server) runSandbox(b *testSandbox, root string) {
	p := &s.sandboxes
	defer close(b.done)
	fail := func(err error) {
		p.Lock()
		defer p.Unlock()
		if p.items[b.key] == b {
			delete(p.items, b.key)
		}
		if b.idle != nil {
			b.idle.Stop()
		}
		if b.port == 0 {
			b.err = err
			close(b.ready)
		}
	}
	cmd, cleanup, err := s.robots.TestProcess(root, b.secret)
	if err != nil {
		fail(err)
		return
	}
	defer cleanup()
	configureManagedProcess(cmd)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		fail(err)
		return
	}
	defer stdin.Close()
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		fail(err)
		return
	}
	p.Lock()
	if p.closed {
		p.Unlock()
		fail(errors.New("工作台正在退出"))
		return
	}
	err = cmd.Start()
	if err == nil {
		b.cmd = cmd
		b.stdin = stdin
		p.expireLocked(b, 35*time.Second)
	}
	p.Unlock()
	if err != nil {
		fail(err)
		return
	}
	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 4096), 1024*1024)
	for scanner.Scan() {
		value, ok := strings.CutPrefix(scanner.Text(), "ALX_SANDBOX_READY=")
		if !ok {
			continue
		}
		port, e := strconv.Atoi(value)
		if e != nil || port < 1 || port > 65535 {
			continue
		}
		p.Lock()
		if b.port == 0 && p.items[b.key] == b {
			b.port = port
			p.expireLocked(b, 30*time.Second)
			close(b.ready)
		}
		p.Unlock()
	}
	if scanner.Err() != nil {
		_ = forceStopManagedProcess(cmd)
	}
	_ = cmd.Wait()
	fail(errors.New("独立测试启动失败或超时，请检查框架与插件依赖"))
}

func (s *server) attachSandbox(w http.ResponseWriter, r *http.Request, root string) {
	key, err := s.runtimeProjectKey(r, root)
	if err != nil {
		writeError(w, 403, err.Error())
		return
	}
	p := &s.sandboxes
	p.Lock()
	b := p.items[key]
	if b == nil || b.port == 0 {
		p.Unlock()
		writeError(w, 409, "测试实例已结束，请重新打开测试台")
		return
	}
	b.users++
	b.epoch++
	b.idle.Stop()
	p.Unlock()
	defer func() {
		p.Lock()
		defer p.Unlock()
		b.users--
		if b.users == 0 && p.items[key] == b {
			p.expireLocked(b, 3*time.Second)
		}
	}()
	r.URL.RawQuery = ""
	r.Header.Del("Cookie")
	r.Header.Del("Authorization")
	r.Header.Set("X-ALX-Sandbox", b.secret)
	s.proxyRobotTest(w, r, root, b.port)
}
