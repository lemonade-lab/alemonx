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

window.__ModuleLoader__.load({
  id: "@alemonx/dsh-workspace-entry",
  factory: () => ({
    inject: ["sessions", "workspaces", "uiWorkspace", "theme"],
    apply(ctx) {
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
      let activePath = target.path;
      const followSelection = () => {
        if (!selected || disposed || window.parent === window) return;
        const state = sessions.list.getSnapshot();
        const folders = workspaces.list.getSnapshot();
        if (state.phase !== "ready" || folders.phase !== "ready") return;
        let current = Object.values(state.byId).find(item => item.retainedBy?.mainView > 0);
        const seen = new Set();
        while (current && ["subagent", "side"].includes(current.origin) && current.parentId) {
          if (seen.has(current.id)) return;
          seen.add(current.id);
          current = state.byId[current.parentId];
        }
        if (!current) return;
        const path = folders.items.find(folder => folder.sessionIds.includes(current.id))?.path;
        if (!path || path === activePath || !imported.has(path)) return;
        activePath = path;
        window.parent.postMessage({ type: "alx:dsh-select-robot", root: path }, window.location.origin);
      };
      const reconcile = () => {
        if (selected) return followSelection();
        if (disposed || opening || selected) return;
        const workspaceState = workspaces.list.getSnapshot();
        const sessionState = sessions.list.getSnapshot();
        if (workspaceState.phase !== "ready" || sessionState.phase !== "ready")
          return;
        const workspace = workspaceState.items.find(
          (item) => item.workspaceId === target.workspaceId,
        );
        if (!workspace) return;
        const archived = new Set(workspaceState.archivedSessionIds);
        const latest = workspace.sessionIds
          .filter((id) => !archived.has(id) && sessionState.byId[id])
          .map((id) => sessionState.byId[id])
          .sort((a, b) => b.updatedAt - a.updatedAt)[0];
        if (latest) {
          selected = true;
          navigation.openSession(latest.id);
          return;
        }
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
