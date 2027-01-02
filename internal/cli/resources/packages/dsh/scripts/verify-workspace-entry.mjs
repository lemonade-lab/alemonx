import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { apply as hostApply } from "../plugins/workspace-entry/index.js";
const clientSource = await readFile(
  new URL("../plugins/workspace-entry/client.js", import.meta.url),
  "utf8",
);

// Exercise the pinned gateway's caller-scoped RPC and the embedded callback.
async function verifyLogin() {
  const origin = "http://127.0.0.1:51234";
  const window = {
    location: { pathname: "/api/v1/browser/http/" + Buffer.from(origin).toString("base64url") + "/", origin: "https://cloud.example" },
    parent: {}, atob, __ModuleLoader__: { load() {} },
  };
  const account = { get startSignIn() { return (...args) => [this, ...args]; } };
  const input = {}, button = {}, status = {}, calls = [];
  const section = {
    dataset: {}, style: {},
    querySelector: key => key === "input" ? input : key === "button" ? button : status,
    remove() { this.isConnected = false; },
  };
  const document = {
    createElement: () => section,
    querySelectorAll: () => [{ getAttribute: () => "waiting", append(el) { el.isConnected = true; } }],
  };
  let change, dispose;
  const install = vm.runInNewContext(clientSource + "\ninstallWebLogin", {
    window, document, URL, URLSearchParams,
    MutationObserver: class { observe() {} disconnect() {} },
    fetch: async (path, options) => { calls.push([path, options.redirect]); return { status: 400 }; },
  });
  const original = Object.getOwnPropertyDescriptor(account, "startSignIn").get;
  install({
    get: () => account,
    locale: { bind: () => () => "waiting" },
    on: (_, listener) => { change = listener; return () => {}; },
    effect: setup => { dispose = setup(); },
  });
  const client = Object.create(account);
  assert.deepEqual(client.startSignIn({}, window.location.origin, "web"), [client, {}, origin, "web"]);
  assert.equal(client.startSignIn({}, "native", "desktop")[2], "native");
  change({ view: { attempt: { id: "test", phase: "waiting-browser" } } });
  const submit = async value => {
    input.value = value;
    await section.onsubmit({ preventDefault() {} });
    assert.equal(input.value, "");
  };
  await submit("https://example.com/oauth/callback?code=x&state=y");
  await submit(origin + "/oauth/callback?code=x&state=y&state=z");
  await submit(origin + "/oauth/callback?code=x");
  assert.equal(calls.length, 0);
  await submit(origin + "/oauth/callback?state=y&code=a%2Bb&extra=ignored");
  assert.deepEqual(calls, [["/oauth/callback?code=a%2Bb&state=y", "manual"]]);
  assert.equal(button.disabled, false);
  change({ view: { attempt: null } });
  assert.equal(section.isConnected, false);
  dispose();
  assert.equal(Object.getOwnPropertyDescriptor(account, "startSignIn").get, original);
}
await verifyLogin();

function snapshot(value) {
  const listeners = new Set();
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next) {
      value = next;
      for (const listener of listeners) listener();
    },
    notify() {
      for (const listener of listeners) listener();
    },
    get count() {
      return listeners.size;
    },
  };
}
function client(
  workspaceState,
  sessionState,
  openWorkspace = async () => {},
  { embedded = false, createWorkspace = async () => {} } = {},
) {
  let factory;
  const messages = [];
  const window = Object.assign(new EventTarget(), {
    location: { origin: "http://127.0.0.1:4242" },
    __ALX_DSH_WORKSPACE__: { workspaceId: "project" },
    __ModuleLoader__: {
      load: (value) => {
        factory = value.factory;
      },
    },
  });
  window.parent = embedded
    ? { postMessage: ({ type }, origin) => messages.push({ type, origin }) }
    : window;
  if (embedded) {
    window.frameElement = { ownerDocument: { documentElement: {} } };
    window.parent.getComputedStyle = () => ({
      getPropertyValue: (key) => ({
        "--theme-accent": "#8e4b13",
        "--theme-surface-panel": "#fcfaf7",
        "--theme-success-text": "#2c7a4b",
        "--theme-danger-soft": "#fdefef",
      })[key] || "",
    });
  }
  vm.runInNewContext(clientSource, { window });

  const imported = [];
  const workspaces = {
    list: snapshot(workspaceState),
    async create({ path }) {
      imported.push(path);
      await createWorkspace(path);
    },
  };
  const sessions = { list: snapshot(sessionState) };
  const opened = [],
    effects = [],
    events = new Map();
  let scheme = "light";
  const services = {
    theme: {
      getTheme: () => ({ active: { colorScheme: scheme } }),
      overrideTokens(source, palette) {
        assert.equal(source, "alemonx.workbench");
        this.palette = palette;
        return () => { delete this.palette; };
      },
      setTheme(next) {
        scheme = next;
        events.get("theme/change")?.(this.getTheme());
      },
    },
    workspaces,
    sessions,
    uiWorkspace: {
      openWorkspace(id) {
        opened.push(id);
        return openWorkspace(id);
      },
      openSession() { assert.fail("launch must not restore an old conversation"); },
    },
  };
  factory().apply({
    inject: () => {},
    get: (key) => services[key],
    effect: (setup) => effects.push(setup()),
    on: (name, listener) => {
      events.set(name, listener);
      return () => events.delete(name);
    },
  });
  return {
    workspaces,
    sessions,
    opened,
    events,
    imported,
    messages,
    theme: services.theme,
    sendTheme(theme) {
      window.dispatchEvent(Object.assign(new Event("message"), {
        source: window.parent, origin: window.location.origin,
        data: { type: "alx:theme", theme },
      }));
    },
    receive(roots, { source = window.parent, origin = window.location.origin } = {}) {
      window.dispatchEvent(Object.assign(new Event("message"), {
        source,
        origin,
        data: { type: "alx:dsh-robot-workspaces", roots },
      }));
    },
    dispose: () => effects.forEach((effect) => effect()),
  };
}
const workspaceState = {
  phase: "ready",
  archivedSessionIds: ["archived"],
  items: [
    { workspaceId: "other", sessionIds: ["foreign"] },
    { workspaceId: "project", sessionIds: ["old", "recent", "archived"] },
  ],
};
const sessionState = {
  phase: "ready",
  current: "foreign",
  byId: {
    old: { id: "old", updatedAt: 1 },
    recent: { id: "recent", updatedAt: 2 },
    archived: { id: "archived", updatedAt: 99 },
    foreign: { id: "foreign", updatedAt: 100 },
  },
};
const restored = client(workspaceState, sessionState);
await new Promise(setImmediate);
assert.deepEqual(restored.opened, ["project"]);
restored.sessions.list.notify();
restored.events.get("connection/reset")();
assert.deepEqual(
  restored.opened,
  ["project"],
  "reconnect must not override subsequent user navigation",
);
restored.dispose();
assert.equal(restored.sessions.list.count, 0);
assert.equal(restored.workspaces.list.count, 0);
let opens = 0,
  release;
const empty = client(
  { ...workspaceState, items: [{ workspaceId: "project", sessionIds: [] }] },
  { phase: "pending", byId: {} },
  () => {
    opens++;
    return new Promise((resolve) => {
      release = resolve;
    });
  },
);
assert.equal(opens, 0);
empty.sessions.list.set({ phase: "ready", byId: {} });
empty.workspaces.list.notify();
assert.equal(
  opens,
  1,
  "baseline bursts must not create multiple blank sessions",
);
release();
await new Promise((resolve) => setTimeout(resolve, 0));
empty.sessions.list.notify();
assert.equal(opens, 1);
empty.dispose();
let attempts = 0;
const retry = client(
  { ...workspaceState, items: [{ workspaceId: "project", sessionIds: [] }] },
  { phase: "ready", byId: {} },
  async () => {
    if (++attempts === 1) throw new Error("disconnected");
  },
);
await new Promise((resolve) => setTimeout(resolve, 0));
retry.events.get("connection/reset")();
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(attempts, 2);
retry.dispose();
const disposed = client(
  { phase: "pending", items: [] },
  { phase: "pending", byId: {} },
);
disposed.dispose();
disposed.workspaces.list.set(workspaceState);
disposed.sessions.list.set(sessionState);
assert.deepEqual(disposed.opened, []);
let importAttempts = 0;
const embedded = client(workspaceState, sessionState, undefined, {
  embedded: true,
  async createWorkspace(path) {
    if (path === "/retry" && ++importAttempts === 1)
      throw new Error("disconnected");
  },
});
assert.deepEqual(embedded.messages, [
  { type: "alx:dsh-theme-ready", origin: "http://127.0.0.1:4242" },
  { type: "alx:dsh-workspaces-ready", origin: "http://127.0.0.1:4242" },
]);
embedded.sendTheme("dark");
assert.equal(embedded.theme.palette["--dsw-alias-brand-primary"].light, "#8e4b13");
for (const [role, value] of Object.entries({
  "surface-panel": "#fcfaf7", "success-text": "#2c7a4b", "danger-soft": "#fdefef",
})) {
  const token = embedded.theme.palette["--dsw-alx-" + role];
  assert.equal(token.light, value);
  assert.equal(token.dark, value);
}
assert.equal(embedded.theme.getTheme().active.colorScheme, "dark");
embedded.sendTheme("invalid");
embedded.theme.setTheme("light");
assert.equal(embedded.messages.filter(m => m.type === "alx:dsh-theme").length, 2);
embedded.receive(["/wrong-origin"], { origin: "http://localhost:4242" });
embedded.receive(["/wrong-source"], { source: {} });
embedded.receive(["/robot-a", null, "", "/robot-a", "/robot-b"]);
embedded.receive(["/robot-b", "/robot-c"]);
await new Promise(setImmediate);
// Changing the main session or starting a new one must not switch X's robot.
const beforeSwitch = embedded.messages.length;
embedded.workspaces.list.set({
  ...workspaceState,
  items: [
    { workspaceId: "project", path: "/project", sessionIds: ["recent", "new"] },
    { workspaceId: "other", path: "/robot-b", sessionIds: ["foreign"] },
  ],
});
for (const id of ["foreign", "new", "foreign"]) {
  embedded.sessions.list.set({
    phase: "ready",
    byId: { [id]: { id, retainedBy: { mainView: 1 } } },
  });
  embedded.events.get("connection/reset")();
}
assert.equal(embedded.messages.length, beforeSwitch);

assert.deepEqual(embedded.imported, ["/robot-a", "/robot-b", "/robot-c"]);
assert.deepEqual(embedded.opened, ["project"], "importing folders must not switch the current session");
embedded.receive(["/retry"]);
await new Promise(setImmediate);
embedded.receive(["/retry", "/robot-a"]);
assert.equal(importAttempts, 2, "a failed workspace import is retryable");
const importedBeforeDispose = embedded.imported.slice();
embedded.dispose();
assert.equal(embedded.theme.palette, undefined);
embedded.receive(["/after-dispose"]);
assert.deepEqual(embedded.imported, importedBeforeDispose);

const standalone = client(workspaceState, sessionState);
standalone.receive(["/standalone"]);
assert.deepEqual(standalone.messages, []);
assert.deepEqual(standalone.imported, []);
standalone.dispose();

let registered, injectIndex;
const localeWrites = [];
const settings = {
  describe: () => [{ ns: "locale", value: {} }],
  update: async (namespace, patch) => localeWrites.push({ namespace, patch }),
};
await hostApply({
  settings,
  workspaceRegistry: {
    archivedSessionIds: [],
    async create(path) {
      registered = path;
      return { id: "canonical-id", path: "/canonical/project", sessionIds: [] };
    },
  },
  sessionController: {
    async create(request) {
      assert.equal(request.workspaceId, "canonical-id");
    },
  },
  on(name, listener) {
    assert.equal(name, "webserver/index-inject");
    injectIndex = listener;
  },
});
assert.equal(registered, process.cwd());
assert.deepEqual(localeWrites, [{ namespace: "locale", patch: { preference: "zh" } }]);
const table = [];
injectIndex(table);
assert.deepEqual(table, [
  {
    kind: "global",
    name: "__ALX_DSH_WORKSPACE__",
    value: { workspaceId: "canonical-id", path: process.cwd() },
  },
]);

await hostApply({
  settings: {
    describe: () => [{ ns: "locale", value: { preference: "en" } }],
    update() { throw new Error("must preserve explicit language choice"); },
  },
  workspaceRegistry: {
    archivedSessionIds: ["old"],
    async create() {
      return {
        id: "existing",
        path: "/canonical/project",
        sessionIds: ["old", "active"],
      };
    },
  },
  sessionController: {
    create() {
      throw new Error("existing workspace must not get another blank session");
    },
  },
  on() {},
});

console.log(
  "DSH workspace entry: project selection, blank conversation, independent navigation, deduplication, reconnect, embedded directory import and disposal verified",
);
