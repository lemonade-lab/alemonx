// The workbench and its proxied Web frame share an origin. Read the resolved
// palette so desktop and browser builds use the same workbench CSS tokens.
function workbenchPalette() {
  const root = window.frameElement?.ownerDocument.documentElement;
  if (!root) return;
  const style = window.parent.getComputedStyle(root);
  const tokens = {};
  const map = {
    "alias-brand-primary": "accent",
    "alias-brand-primary-invert": "accent-contrast",
    "alias-brand-primary-new-colorprimary-new-color": "accent",
    "alias-state-business-primary": "accent",
    "alias-state-business-tertiary": "accent-soft",
    "alias-appearance-selected-fill": "accent-soft",
    "alias-appearance-selected-border": "accent",
    "alias-border-selected": "accent",
    "alias-link": "accent-text",
    "alias-bg-base": "surface-page",
    "alias-bg-layer-1": "surface-panel",
    "alias-bg-layer-2": "surface-raised",
    "alias-bg-overlay": "surface-panel",
    "alias-interactive-bg-hover": "surface-hover",
    "alias-label-primary": "text-primary",
    "alias-label-secondary": "text-secondary",
    "alias-label-tertiary": "text-muted",
    // The sidebar and composer bypass the generic surface aliases.
    "specific-sidebar-fill": "surface-section",
    "specific-sidebar-glass-fill": "surface-section",
    "specific-sidebar-glass-collapsed-fill": "surface-section",
    "specific-sidebar-glass-collapsed-hover": "surface-hover",
    "specific-input-major": "surface-panel",
    "specific-selector": "surface-input",
    "alias-bg-module-platform": "surface-section",
    "alias-bg-l1": "surface-panel",
    "alias-bg-l2": "surface-raised",
    "alias-button-elevated-fill": "surface-panel",
    "alias-button-floating-fill": "surface-panel",
    "alias-button-floating-hover": "surface-hover",
    "alias-button-info-fill": "accent",
    "alias-button-info-hover": "accent-hover",
    "alias-label-on-color": "accent-contrast",
    "alias-label-primary-bluish": "accent-soft-text",
    "alias-label-caption": "text-faint",
    "alias-interactive-bg-hover-solid": "surface-hover",
    "alias-border-l1": "surface-hover",
    "alias-border-l2": "surface-active",
    "alias-border-l3": "control-track",
    "alias-border-l4": "text-muted",
  };
  for (const [alias, role] of Object.entries(map)) {
    const color = style.getPropertyValue("--theme-" + role).trim();
    if (color) tokens["--dsw-" + alias] = { light: color, dark: color };
  }
  // The robot tab is an ALemonX surface. Keep these semantic roles separate
  // from the harness aliases (whose names change across releases).
  for (const role of [
    "surface-page", "surface-panel", "surface-raised", "surface-hover", "surface-input", "surface-active",
    "text-primary", "text-secondary", "text-muted", "accent", "accent-hover",
    "accent-soft", "accent-soft-text", "accent-contrast", "success-text",
    "success-soft", "danger-text", "danger-soft", "border-default", "border-strong",
  ]) {
    const color = style.getPropertyValue("--theme-" + role).trim();
    if (color) tokens["--dsw-alx-" + role] = { light: color, dark: color };
  }
  return tokens;
}

// DSH Web only accepts an HTTP loopback callback. Even on localhost the
// browser may be outside the DSH container. Use the managed frame's address.
function installWebLogin(ctx) {
  const mount = /^\/api\/v1\/browser\/http\/([\w-]+)\/$/.exec(window.location.pathname);
  if (!mount || window.parent === window) return;
  let origin;
  try {
    origin = window.atob(mount[1]);
    if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) || new URL(origin).origin !== origin) return;
  } catch {
    return;
  }

  // DSH's gateway generates a caller-scoped getter for each RPC. Keep its
  // permissions and receiver intact, and restore the getter on reconnect.
  let owner = ctx.get("remote:account");
  while (owner && !Object.hasOwn(owner, "startSignIn")) owner = Object.getPrototypeOf(owner);
  const method = owner && Object.getOwnPropertyDescriptor(owner, "startSignIn");
  if (!method?.get || !method.configurable) return;
  function signIn() {
    const start = method.get.call(this);
    return (client, callback, source) =>
      start(client, source === "web" && callback === window.location.origin ? origin : callback, source);
  }
  Object.defineProperty(owner, "startSignIn", { ...method, get: signIn });

  const t = ctx.locale.bind("settings.account");
  let active;
  // React mounts the sign-in modal after the account event. Keep DSH's own
  // copy-link and cancel actions accessible while waiting for the callback.
  const mountForm = () => {
    if (!active || active.isConnected) return;
    const modal = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
      .find(el => el.getAttribute("aria-label") === t("browserTitle"));
    if (modal) modal.append(active);
  };
  const observer = new MutationObserver(mountForm);
  const clear = () => {
    observer.disconnect();
    active?.remove();
    active = undefined;
  };
  const stop = ctx.on("account-ui/change", ({ view }) => {
    const attempt = view?.attempt;
    if (attempt?.phase !== "waiting-browser") return clear();
    if (active?.dataset.attempt === attempt.id) return;
    clear();
    active = callbackForm(origin);
    active.dataset.attempt = attempt.id;
    observer.observe(document.body, { subtree: true, childList: true });
    mountForm();
  });
  ctx.effect(() => () => {
    stop();
    clear();
    if (Object.getOwnPropertyDescriptor(owner, "startSignIn")?.get === signIn)
      Object.defineProperty(owner, "startSignIn", method);
  });
}

function callbackForm(origin) {
  const section = document.createElement("section");
  section.style.cssText = "padding:16px 20px;border-top:1px solid var(--dsw-alx-border-default,#8884);font:14px/1.55 system-ui;color:var(--dsw-alx-text-secondary,inherit);text-align:left";
  section.innerHTML = `<strong>云端登录</strong>
    <p style="margin:6px 0 12px">授权后若显示无法连接，请复制新窗口地址栏的完整链接，粘贴到下方。仅使用你本次授权的链接，请勿分享。</p>
    <form style="display:flex;gap:8px">
      <input aria-label="本机回调链接" type="password" autocomplete="new-password" required style="min-width:0;flex:1;padding:8px;border:1px solid var(--dsw-alx-border-strong,#8886);border-radius:8px;background:transparent;color:inherit">
      <button style="border:0;border-radius:8px;padding:8px 14px;background:var(--dsw-alx-accent,#4866d9);color:var(--dsw-alx-accent-contrast,white);cursor:pointer">完成登录</button>
    </form><div role="status"></div>`;
  const input = section.querySelector("input");
  const button = section.querySelector("button");
  const status = section.querySelector('[role="status"]');
  const callback = origin + "/oauth/callback";
  input.placeholder = callback + "?…";
  section.onsubmit = async event => {
    event.preventDefault();
    if (button.disabled || !section.isConnected) return;
    const value = input.value.trim();
    input.value = "";
    if (!value.startsWith(callback + "?")) {
      status.textContent = "请复制本次授权后以 " + callback + " 开头的地址。";
      return;
    }
    const params = new URL(value).searchParams;
    if (["code", "state"].some(key => !params.get(key) || params.getAll(key).length !== 1)) {
      status.textContent = "链接不完整，请复制授权后的完整地址。";
      return;
    }
    button.disabled = true;
    status.textContent = "正在验证…";
    try {
      // DSH validates state, expiration and PKCE. Never navigate to the
      // supplied URL, forward extra parameters or follow the external redirect.
      const query = new URLSearchParams({ code: params.get("code"), state: params.get("state") });
      const response = await fetch("/oauth/callback?" + query, {
        redirect: "manual", cache: "no-store", referrerPolicy: "no-referrer",
      });
      if (response.type === "opaqueredirect") return;
      status.textContent = "回调未通过，请检查链接或重新登录。";
    } catch {
      status.textContent = "连接中断，请检查登录状态后重试。";
    }
    button.disabled = false;
  };
  return section;
}

window.__ModuleLoader__.load({
  id: "@alemonx/dsh-workspace-entry",
  factory: () => ({
    inject: ["sessions", "workspaces", "uiWorkspace", "theme"],
    apply(ctx) {
      ctx.inject(["remote:account", "locale"], installWebLogin);
      const target = window.__ALX_DSH_WORKSPACE__;
      if (!target || typeof target.workspaceId !== "string") {
        throw new Error("无法读取当前项目的 DSH 工作区，请重新打开 Web 版。");
      }
      if (window.parent !== window) {
        const theme = ctx.get("theme");
        let scheme = theme.getTheme().active.colorScheme;
        let clearPalette;
        let previous;
        const receiveTheme = (event) => {
          if (event.source !== window.parent || event.origin !== window.location.origin ||
              event.data?.type !== "alx:theme") return;
          const next = event.data.theme;
          // Keep system and custom palettes when the resolved appearance matches.
          if (next !== "light" && next !== "dark") return;
          if (next !== scheme) theme.setTheme(next);
          const palette = workbenchPalette();
          const signature = JSON.stringify(palette);
          if (palette && signature !== previous) {
            previous = signature;
            clearPalette = theme.overrideTokens("alemonx.workbench", palette);
          }
        };
        const stopTheme = ctx.on("theme/change", ({ active }) => {
          if (scheme === active.colorScheme) return;
          scheme = active.colorScheme;
          window.parent.postMessage({ type: "alx:dsh-theme", theme: scheme }, window.location.origin);
        });
        window.addEventListener("message", receiveTheme);
        window.parent.postMessage({ type: "alx:dsh-theme-ready" }, window.location.origin);
        ctx.effect(() => () => {
          window.removeEventListener("message", receiveTheme);
          stopTheme();
          clearPalette?.();
        }, "alemonx.theme");
      }
      const sessions = ctx.get("sessions");
      const workspaces = ctx.get("workspaces");
      const navigation = ctx.get("uiWorkspace");
      let disposed = false;
      let opening = false;
      let selected = false;
      // The launch directory is a one-time hint. After this open, DSH owns
      // navigation. Mirroring the active session into the workbench remounts the iframe.
      const reconcile = () => {
        if (disposed || opening || selected) return;
        const workspaceState = workspaces.list.getSnapshot();
        const sessionState = sessions.list.getSnapshot();
        if (workspaceState.phase !== "ready" || sessionState.phase !== "ready")
          return;
        const workspace = workspaceState.items.find(
          (item) => item.workspaceId === target.workspaceId,
        );
        if (!workspace) return;
        // The official action reuses a blank draft or creates a new one.
        opening = true;
        navigation
          .openWorkspace(workspace.workspaceId)
          .then(() => {
            if (!disposed) selected = true;
          })
          .catch(() => {
            // A reconnect publishes new snapshots and retries this initial open.
          })
          .finally(() => {
            opening = false;
          });
      };
      // AlemonX adds robot folders through the same official action as
      // the workspace picker. It never removes or selects imported folders.
      const imported = new Set();
      const receiveRobotWorkspaces = (event) => {
        if (window.parent === window || event.source !== window.parent ||
            event.origin !== window.location.origin ||
            event.data?.type !== "alx:dsh-robot-workspaces" ||
            !Array.isArray(event.data.roots)) return;
        for (const path of event.data.roots) {
          if (typeof path !== "string" || !path || imported.has(path)) continue;
          imported.add(path);
          void workspaces.create({ path }).catch(() => imported.delete(path));
        }
      };
      window.addEventListener("message", receiveRobotWorkspaces);
      if (window.parent !== window)
        window.parent.postMessage({ type: "alx:dsh-workspaces-ready" }, window.location.origin);
      const stopWorkspaces = workspaces.list.subscribe(reconcile);
      const stopSessions = sessions.list.subscribe(reconcile);
      const stopReconnect = ctx.on("connection/reset", reconcile);
      ctx.effect(
        () => () => {
          disposed = true;
          window.removeEventListener("message", receiveRobotWorkspaces);
          stopWorkspaces();
          stopSessions();
          stopReconnect();
        },
        "alemonx.workspace-entry",
      );
      reconcile();
    },
  }),
});
