package robot

import (
	"context"
	"strings"
	"testing"
)

func TestSendImageRequiresConfirmedDestination(t *testing.T) {
	for _, target := range []ImageTarget{
		{BotID: "example", Destination: "test"},
		{BotID: "example", Confirm: true},
		{Destination: "test", Confirm: true},
	} {
		if _, err := (Manager{}).CheckRuntime(context.Background(), "", "image", &target); err == nil || !strings.Contains(err.Error(), "确认发送") {
			t.Fatal("missing confirmation guard", err)
		}
	}
}

func TestContainerLoopbackAndMountAdvice(t *testing.T) {
	yes, no := true, false
	c := ContainerCheck{Container: true, Address: "127.0.0.1", Port: 3100, Reachable: &yes, ConfigMounted: &no}
	c.explain()
	text := strings.Join(c.Advice, ",")
	if !strings.Contains(text, "回环") || !strings.Contains(text, "挂载") {
		t.Fatal(text)
	}
	c = ContainerCheck{Container: true}
	c.explain()
	if len(c.Advice) != 1 || !strings.Contains(c.Advice[0], "未开启") {
		t.Fatal(c.Advice)
	}
}
