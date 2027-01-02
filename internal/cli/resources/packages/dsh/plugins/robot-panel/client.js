window.__ModuleLoader__.load({
  id: "@alemonx/dsh-robot-panel",
  factory: (require) => {
    const { createElement: h, useState, useEffect, useRef } = require("react");
    const id = "@alemonx/dsh-robot-panel";
    const title = () => "机器人";
    const row = {
      display: "flex",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
    };
    const accent = "var(--dsw-alx-accent,var(--dsw-alias-state-business-primary))";
    const soft = "var(--dsw-alx-accent-soft,var(--dsw-alias-state-business-tertiary))";
    const muted = "var(--dsw-alx-text-muted,var(--dsw-alias-label-tertiary))";
    const line = "1px solid var(--hair)";

    const button = {
      border: line,
      borderRadius: 7,
      padding: "5px 9px",
      background: "var(--dsw-alx-surface-raised,transparent)",
      color: "var(--dsw-alx-text-secondary,inherit)",
      cursor: "pointer",
      fontSize: 12,
    };
    const primary = {
      ...button,
      background: accent,
      color: "var(--dsw-alx-accent-contrast,var(--dsw-alias-label-on-color))",
      border: "1px solid transparent",
      fontWeight: 600,
    };
    const card = {
      padding: 10,
      marginBlock: 6,
      borderRadius: 8,
      background: "var(--dsw-alx-surface-raised,var(--dsw-alias-bg-layer-1))",
    };
    const glyphs = {
      bot: "M12 3v4M9 3h3M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM8 12v2m8-2v2M9 17h6M1 12v4m22-4v4",
      refresh: "M20 10a8 8 0 1 0-2 8M20 4v6h-6",
      stop: "M6 6h12v12H6z",
      start: "M6 4l13 8-13 8z",
      down: "m6 9 6 6 6-6",
      more: "M5 12h.1M12 12h.1M19 12h.1",
      chat: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h4",
      package: "m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
      info: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 11v5m0-9v.3",
      pin: "m15 3 6 6-3 1-4 5-1 4-8-8 4-1 5-4zM9 15l-6 6",
    };
    const icon = (name, size = 15) =>
      h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: name === "more" ? 3 : 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        h("path", { d: glyphs[name] }),
      );
    const css = `
    .alx-bot{
      --hair:var(--dsw-alx-border-default,color-mix(in srgb,currentColor 11%,transparent));
      --hover:var(--dsw-alx-surface-hover,var(--dsw-alias-interactive-bg-hover));
      --ink:var(--dsw-alx-accent-soft-text,${accent});
      --wash:${soft};
      --sub:${muted};
      --ok:var(--dsw-alx-success-text,var(--dsw-alias-state-success-primary));
      --bad:var(--dsw-alx-danger-text,var(--dsw-alias-state-error-primary));
      --panel:var(--dsw-alx-surface-panel,var(--dsw-alias-bg-layer-1));
      --raised:var(--dsw-alx-surface-raised,var(--dsw-alias-bg-layer-2));
      --danger-wash:var(--dsw-alx-danger-soft,color-mix(in srgb,var(--bad) 9%,transparent));
      --success-wash:var(--dsw-alx-success-soft,color-mix(in srgb,var(--ok) 9%,transparent));
      background:var(--panel);
      height:100%;min-height:0;display:flex;flex-direction:column;overflow-wrap:anywhere;font-size:13px;line-height:1.5;color:var(--dsw-alx-text-primary,var(--dsw-alias-label-primary));container-type:inline-size;font-variant-numeric:tabular-nums}
    .alx-bot *{box-sizing:border-box}
    .alx-bot .ab-body details[open]>summary{background:var(--raised)}
    .alx-bot .ab-actions button,.alx-bot .ab-line button[data-command=reload]{font-weight:650}
    .alx-bot .ab-body .ab-trace,.alx-bot .ab-body .ab-line{padding-inline:5px}
    .alx-bot .ab-actions>button[data-command=stop]:not(:hover){color:var(--dsw-alx-text-secondary,inherit)}
    .alx-bot .ab-icon:focus-visible{outline-offset:0}
    .alx-bot button,.alx-bot summary{cursor:pointer;transition:background-color .12s ease}
    .alx-bot button{appearance:none;border:0;margin:0;background:transparent;color:inherit;font:inherit;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:28px;border-radius:7px;white-space:nowrap;font-size:12px;padding-inline:8px}
    .alx-bot button:hover:not(:disabled),.alx-bot summary:hover,.alx-bot .ab-line:hover{background-color:var(--hover)!important}
    .alx-bot button[data-main]:hover:not(:disabled){background-color:var(--dsw-alx-accent-hover,var(--ink))!important}
    .alx-bot button:disabled{opacity:.48;cursor:default}
    .alx-bot :is(button,input,summary,select):focus-visible{outline:2px solid var(--ink);outline-offset:1px}
    .alx-bot .ab-head{padding:14px 13px 0;border-bottom:1px solid var(--hair);position:relative;z-index:2}
    .alx-bot .ab-title,.alx-bot .ab-actions,.alx-bot .ab-line,.alx-bot .ab-nav,.alx-bot .ab-label{display:flex;align-items:center;gap:6px}
    .alx-bot .ab-title{gap:9px}
    .alx-bot .ab-logo{display:grid;place-items:center;width:34px;height:34px;flex:none;background:var(--wash);color:var(--ink);border-radius:10px}
    .alx-bot .ab-name{flex:1;min-width:0}
    .alx-bot .ab-name strong{font-size:15px;display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .alx-bot small,.alx-bot .ab-meta{font-size:12px;color:var(--sub)}
    .alx-bot .ab-icon{padding:0;width:28px;flex:none}
    .alx-bot .ab-actions{margin:12px 0 5px;flex-wrap:wrap}
    .alx-bot .ab-actions>button{flex:1;min-height:31px;border:1px solid var(--hair)}
    .alx-bot .ab-actions>button[data-command=stop]:hover{color:var(--bad)}
    .alx-bot .ab-nav{gap:4px;margin-block:10px 8px}
    .alx-bot .ab-nav button{padding:0 1px 8px;border-radius:0;min-height:34px;color:var(--sub);font-size:13px;border-bottom:0}
    .alx-bot .ab-nav button[aria-pressed=true]{background:var(--wash);color:var(--ink);font-weight:650;border-color:transparent}
    .alx-bot .ab-count{font-size:11px;padding:0 5px;border-radius:6px;background:var(--hover)}
    .alx-bot .ab-body{flex:1;min-height:0;overflow:auto;padding:0 13px 14px;scrollbar-width:none;scrollbar-gutter:auto}
    .alx-bot .ab-label{justify-content:space-between;font-weight:600;margin:15px 0 8px}
    .alx-bot .ab-label button{color:var(--ink);font-weight:400;padding-inline:4px}
    .alx-bot .ab-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background:var(--raised);border-radius:10px;border:1px solid var(--hair);padding-block:12px;margin-block:10px}
    .alx-bot .ab-metrics>span{display:grid;padding-inline:12px;gap:3px}
    .alx-bot .ab-metrics>span+span{border-left:1px solid var(--hover)}
    .alx-bot .ab-metrics b{font-size:19px;letter-spacing:-.5px;line-height:1.2}
    .alx-bot .ab-line{padding:8px 3px;border-radius:6px;gap:9px;min-height:38px}
    .alx-bot .ab-line>span{min-width:0;flex:1}
    .alx-bot .ab-line b{display:block;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-weight:550}
    .alx-bot .ab-line small{display:block}
    .alx-bot .ab-menu{position:absolute;right:10px;top:52px;padding:5px;background:var(--raised);border:1px solid var(--hair);border-radius:10px;box-shadow:var(--dsw-alias-shadow-overlay,none);display:grid;min-width:126px;z-index:3}
    .alx-bot .ab-menu button{justify-content:flex-start;border:0!important}
    .alx-bot details>summary{list-style:none;cursor:pointer;border-radius:5px}
    .alx-bot summary::-webkit-details-marker{display:none}
    .alx-bot .ab-caret{display:inline-flex;color:var(--sub)}
    .alx-bot .ab-empty{padding:24px 6px;text-align:center;color:var(--sub)}
    .alx-bot .ab-notice{margin-block:8px;padding:8px 10px;background:var(--wash);border-radius:7px;font-size:12px}
    .alx-bot .ab-foot{display:flex;justify-content:space-between;align-items:center;padding:5px 12px;border-top:1px solid var(--hair);color:var(--sub);font-size:11px}
    .alx-bot [hidden]{display:none!important}
    .alx-bot .ab-actions>button:not([data-main]),.alx-bot .ab-line button[data-command=reload]{background:var(--raised)!important}
    .alx-bot .ab-actions>button:not([data-main]):hover:not(:disabled),.alx-bot .ab-line button[data-command=reload]:hover:not(:disabled){background:var(--hover)!important}
    .alx-bot .ab-body :is(input,select){background:var(--dsw-alx-surface-input,var(--raised))!important;color:inherit!important}
    .alx-bot .ab-head .ab-menu{background:var(--panel)}
    .alx-bot .ab-nav button[aria-pressed=true]:hover:not(:disabled){background:var(--wash)!important}
    .alx-bot .ab-actions>button{flex:1 1 0;max-width:145px}
    .alx-bot .ab-actions>button[data-main]{max-width:none}
    .alx-bot .ab-actions>button[data-command=stop]:hover{background:color-mix(in srgb,var(--bad) 10%,transparent)!important}
    .alx-bot .ab-nav button{background:transparent;flex:1;gap:6px;padding:4px 5px;border-radius:7px;min-height:30px}
    .alx-bot .ab-nav button:hover:not(:disabled){color:var(--ink);background:var(--hover)!important}
    .alx-bot .ab-nav button[aria-pressed=true] .ab-count{background:transparent;color:inherit}
    .alx-bot .ab-label{font-size:13px;margin-top:17px}
    .alx-bot .ab-line>span:last-child{flex:none}
    .alx-bot .ab-body>div>details>summary{padding-block:6px}
    .alx-bot .ab-caret{vertical-align:middle}
    .alx-bot .ab-trace{display:flex;align-items:center;gap:9px;padding:10px 2px;min-width:0}
    .alx-bot .ab-trace b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:550}
    .alx-bot .ab-trace time{font-size:11px;color:var(--sub)}
    .alx-bot .ab-trace>small{font-size:11px;padding:2px 6px;white-space:nowrap;border-radius:5px}
    .alx-bot .ab-alert{display:flex;align-items:center;width:100%;gap:7px;padding:9px 10px;margin-block:9px;border-radius:7px;color:var(--bad);background:var(--danger-wash);font-weight:500}
    .alx-bot .ab-alert span{min-width:0;text-overflow:ellipsis;overflow:hidden;flex:1;text-align:left}
    .alx-bot .ab-line svg{flex-shrink:0}
    .alx-bot .ab-title button{color:var(--sub)}
    .alx-bot .ab-alert{background:var(--danger-wash);color:var(--bad);border:1px solid var(--hair);padding:9px 10px;display:flex;justify-content:flex-start;text-align:left;min-height:38px}
    .alx-bot .ab-alert span{white-space:normal}
    .alx-bot .ab-alert strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .alx-bot details[open]>summary .ab-caret{transform:rotate(180deg)}
    .alx-bot button.ab-summary{display:flex;flex:1;justify-content:flex-start;min-width:0;text-align:left;white-space:normal;font-size:13px;align-items:center;gap:8px;min-width:0;padding:7px 0}
    .alx-bot .ab-summary>span{min-width:0;flex:1}
    .alx-bot .ab-summary b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:550}
    .alx-bot .ab-summary small{display:block}
    .alx-bot .ab-summary>i:first-child{flex:none;width:29px;height:29px;background:var(--raised);border-radius:7px;display:grid;place-items:center;color:var(--sub)}
    .alx-bot .ab-body>div>details>summary{min-height:33px}
    .alx-bot button[aria-pressed=true].ab-icon{background:var(--wash)}
    .alx-bot .ab-line>button[data-command=reload]{border:1px solid var(--hair)!important}
    .alx-bot .ab-metrics{background:var(--raised);border:1px solid var(--hair)}
    .alx-bot .ab-tools{display:flex;align-items:center;justify-content:space-between;padding-block:10px}
    .alx-bot .ab-tools button{gap:5px}
    .alx-bot .ab-tools button:last-child{border:0!important;background:var(--hover)!important}
    .alx-bot .ab-empty svg{display:block;margin:auto}
    .alx-bot .ab-foot button{padding:0 4px;min-height:22px;font-size:11px}
    .alx-bot .ab-foot button:hover{color:var(--ink)}
    .alx-bot .ab-summary>span small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .alx-bot .ab-body details[open]>summary{background:var(--hover)}
    .alx-bot .ab-title .ab-icon[aria-expanded=true]{background:var(--hover)}
    .alx-bot .ab-label button{min-height:26px}
    .alx-bot .ab-line button[aria-pressed=true]{background:var(--wash)}
    .alx-bot .ab-line button[data-command=reload]{border:1px solid var(--hair)}
    .alx-bot .ab-body .ab-alert:focus-visible{outline-color:var(--bad)}
    .alx-bot .ab-foot{font-variant-numeric:tabular-nums}
    .alx-bot .ab-body select{color:inherit}
    .alx-bot .ab-summary>span{overflow:hidden}
    .alx-bot .ab-label .ab-more{display:inline-flex;align-items:center}
    .alx-bot .ab-summary .ab-caret{flex:none}
    .alx-bot .ab-actions>button svg{width:15px;height:15px}
    .alx-bot .ab-line .ab-icon{color:var(--sub)}
    .alx-bot .ab-notice{max-height:6em;overflow:auto}
    .alx-bot .ab-head .ab-notice{display:flex;align-items:center;justify-content:space-between;gap:5px;padding-block:4px}
    .alx-bot .ab-head .ab-notice button{font-size:16px}
    .alx-bot .ab-menu button{min-height:32px}
    .alx-bot .ab-summary[aria-expanded=true] .ab-caret{transform:rotate(180deg)}
    .alx-bot .ab-body .ab-line{padding-block:5px}
    .alx-bot .ab-summary[aria-expanded=true]{color:var(--ink)}
    .alx-bot .ab-nav button:focus-visible{outline-offset:-2px}
    .alx-bot .ab-line button:focus-visible{outline-offset:-2px}
    .alx-bot .ab-tools{gap:5px;flex-wrap:wrap}
    .alx-bot .ab-body .ab-alert:hover:not(:disabled){background:color-mix(in srgb,var(--bad) 14%,transparent)!important}
    .alx-bot .ab-body .ab-alert svg{flex:none}
    .alx-bot .ab-metrics b{font-variant-numeric:tabular-nums}
    .alx-bot input::placeholder{color:var(--sub)}
    .alx-bot .ab-no-events{text-align:center;padding:20px 12px;border:1px dashed var(--hair);border-radius:10px;color:var(--sub);line-height:1.6}
    .alx-bot .ab-no-events svg{margin:0 auto 8px;display:block}
    .alx-bot .ab-no-events button{margin-top:10px}
    @container (max-width:370px){.alx-bot .ab-summary>i:first-child{display:none}.alx-bot .ab-line{gap:4px}.alx-bot .ab-line>button[data-command=reload] svg{display:none}.alx-bot .ab-line>button[data-command=reload]{padding-inline:6px}.alx-bot small{font-size:11px}}
    @container (max-width:310px){.alx-bot .ab-trace{gap:5px}.alx-bot .ab-trace time{font-size:10px}.alx-bot .ab-trace>small{padding-inline:4px}}
    .alx-bot .ab-label button{border:0!important}
    .alx-bot .ab-foot{min-height:29px}
    .alx-bot .ab-body select,.alx-bot .ab-body input{border:1px solid var(--hair)!important;min-width:0}
    .alx-bot .ab-body option{background:var(--raised);color:var(--dsw-alx-text-primary,inherit)}
    @container (min-width:465px){.alx-bot .ab-head{display:grid;grid-template-columns:1fr auto;column-gap:9px}.alx-bot .ab-actions{grid-column:2;grid-row:1;margin:0}.alx-bot .ab-nav,.alx-bot .ab-notice{grid-column:1/-1}.alx-bot .ab-nav{justify-content:flex-start;gap:6px}.alx-bot .ab-nav button{flex:none;padding-inline:12px}}
    @container (max-width:290px){.alx-bot .ab-nav{gap:3px}.alx-bot .ab-head{padding-inline:8px}.alx-bot .ab-body{padding-inline:8px}.alx-bot .ab-metrics>span{padding-inline:6px}.alx-bot .ab-logo{display:none}.alx-bot .ab-actions>button{padding-inline:5px}}
    `;
    const between = { ...row, justifyContent: "space-between" };
    const hint = { color: muted, fontSize: 12 };
    const field = (label, value) =>
      h(
        "div",
        { key: label, style: { ...between, paddingBlock: 3 } },
        h("span", { style: hint }, label),
        value || "—",
      );
    const pill = (label, good) =>
      h(
        "span",
        {
          style: {
            flex: "0 0 auto",
            borderRadius: 20,
            padding: "2px 9px",
            fontSize: 12,
            background: good
              ? "var(--success-wash)"
              : soft,
            color: good ? "var(--ok)" : accent,
          },
        },
        label,
      );
    const total = (accounts, key) =>
      accounts.reduce((n, a) => n + (a[key] || 0), 0);
    const failed = (m) => /失败|异常|超时|未收到回执/.test(m.result);
    const report = (message) =>
      [
        "请根据这次追踪定位问题，先核对项目和插件入口，再给出修复与复测步骤。",
        "追踪编号：" +
          message.id +
          " · " +
          new Date(message.time).toLocaleString(),
        "结果：" + message.result,
        ...(message.steps || []).map((step) =>
          [step.label, step.plugin, step.ms + " ms"]
            .filter(Boolean)
            .join(" · "),
        ),
        message.advice,
      ]
        .filter(Boolean)
        .join("\n");

    function Trace({ message, fresh }) {
      const [copy, setCopy] = useState("");
      const steps = message.steps || [];
      const plugins = [
        ...new Set(steps.map((step) => step.plugin).filter(Boolean)),
      ];
      return h(
        "details",
        { style: { borderBottom: line } },
        h(
          "summary",
          { className: "ab-trace", title: message.result + " · " + message.id },
          h(
            "time",
            null,
            new Date(message.time).toLocaleTimeString([], { hour12: false }),
          ),
          h(
            "b",
            null,
            fresh && h("em", { style: { color: accent } }, "新 · "),
            plugins.join(" / ") || "未关联插件",
          ),
          h(
            "small",
            {
              style: {
                color: failed(message)
                  ? "var(--bad)"
                  : message.result === "发送成功"
                    ? "var(--ok)"
                    : muted,
                background: failed(message) ? "var(--danger-wash)" : message.result==="发送成功" ? "var(--success-wash)" : "var(--raised)",
              },
            },
            message.result,
          ),
          h("i", { className: "ab-caret" }, icon("down", 12)),
        ),
        h(
          "div",
          { style: card },
          h("small", { style: hint }, "追踪编号 ", message.id),
          ...steps.map((step, index) =>
            h(
              "div",
              {
                key: index,
                style: {
                  ...between,
                  borderLeft: "2px solid " + accent,
                  paddingLeft: 8,
                  marginBlock: 6,
                },
              },
              [step.label, step.plugin].filter(Boolean).join(" · "),
              h("small", null, step.ms, " ms"),
            ),
          ),
          message.truncated && h("small", null, "部分步骤已截断"),
          h("p", { style: { marginBlock: 8 } }, message.advice),
          h(
            "button",
            {
              style: button,
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(report(message));
                  setCopy("已复制，粘贴到对话中排查");
                } catch {
                  setCopy("复制失败，请手动选择上方追踪内容");
                }
              },
            },
            "复制排障信息",
          ),
          h("div", { role: "status", style: hint }, copy),
        ),
      );
    }

    function useControl(data, refresh) {
      const [feedback, setFeedback] = useState(null);
      useEffect(() => {
        if (!feedback?.done || feedback.failed) return;
        const timer = setTimeout(() => setFeedback(null), 5000);
        return () => clearTimeout(timer);
      }, [feedback]);
      const current = useRef(null);
      const timeout = useRef(null);
      useEffect(() => {
        function receive(event) {
          const reply = event.data;
          if (
            event.source !== window.parent ||
            event.origin !== window.location.origin ||
            reply?.type !== "alx:dsh-control-result" ||
            !current.current ||
            reply.id !== current.current
          )
            return;
          setFeedback(reply);
          if (reply.done) {
            current.current = null;
            clearTimeout(timeout.current);
            refresh();
          }
        }
        window.addEventListener("message", receive);
        return () => {
          clearTimeout(timeout.current);
          window.removeEventListener("message", receive);
        };
      }, []);
      function send(command, pkg = "") {
        if (current.current) return;
        const requestId = crypto.randomUUID();
        current.current = requestId;
        const rt = data.runtime;
        setFeedback({ message: "等待工作台确认…", done: false });
        window.parent.postMessage(
          {
            type: "alx:dsh-control",
            id: requestId,
            command,
            root: data.root,
            instance: rt?.instance || "",
            manager: rt?.manager,
            kind: rt?.kind,
            package: pkg,
          },
          window.location.origin,
        );
        // A disconnected parent cannot acknowledge the request.
        timeout.current = setTimeout(() => {
          if (current.current !== requestId) return;
          current.current = null;
          setFeedback({
            done: true,
            failed: true,
            message: "未收到任务结果，请刷新核对状态后再操作。",
          });
          refresh();
        }, 185000);
      }
      function action(label, command, pkg = "", main = false) {
        const pending = !!feedback && !feedback.done;
        return h(
          "button",
          {
            style: {
              ...(main ? primary : button),
              opacity: pending ? 0.55 : 1,
            },
            "data-command": command,
            "data-main": main || undefined,
            title: pkg ? label + " · " + pkg : label,
            disabled: pending,
            onClick: () => send(command, pkg),
          },
          icon(
            {
              start: "start",
              dev: "start",
              pm2: "start",
              restart: "refresh",
              stop: "stop",
              reload: "refresh",
            }[command],
            14,
          ),
          label,
        );
      }
      return { feedback, action, dismiss: () => setFeedback(null) };
    }

    function Overview({ data }) {
      const p = data.overview,
        rt = data.runtime;
      const accounts = data.health?.accounts || [];
      const ready = accounts.filter((a) => a.state === "ready").length;
      const platforms = (p?.platforms || []).filter(
        (x) => x.installed || x.declared,
      );
      const go = (label, section, main = false) =>
        window.parent !== window &&
        h(
          "button",
          {
            style: main ? primary : button,
            onClick: () =>
              window.parent.postMessage(
                { type: "alx:dsh-open-runtime", root: data.root, section },
                window.location.origin,
              ),
          },
          label,
        );
      const scripts = p
        ? ["dev", "app", "build", "start"].filter(
            (k) => p["has" + k[0].toUpperCase() + k.slice(1) + "Script"],
          )
        : [];
      return h(
        "div",
        null,
        h(
          "div",
          { className: "ab-label" },
          "平台连接",
          rt && accounts.length
            ? h("small", null, ready + " / " + accounts.length + " 在线")
            : go("平台配置", "config"),
        ),
        rt
          ? h(
              "div",
              null,
              ...accounts.map((a, i) =>
                h(
                  "div",
                  { className: "ab-line", key: i },
                  h("span", null, h("b", null, a.platform, " · ", a.botId)),
                  pill(
                    a.state === "ready" ? "在线" : a.state,
                    a.state === "ready",
                  ),
                ),
              ),
              !accounts.length &&
                h(
                  "small",
                  null,
                  data.healthError ||
                    (data.health?.configured === false
                      ? "还未配置账号"
                      : "当前实例未返回账号信息"),
                ),
              accounts.length > 0 &&
                h(
                  "div",
                  { className: "ab-metrics" },
                  ...[
                    ["收到", "received"],
                    ["发出", "sent"],
                    ["失败", "failure"],
                  ].map(([label, k]) =>
                    h(
                      "span",
                      { key: k },
                      h("small", null, label),
                      h(
                        "b",
                        {
                          style: {
                            color:
                              k === "failure" && total(accounts, k)
                                ? "var(--bad)"
                                : undefined,
                          },
                        },
                        total(accounts, k).toLocaleString(),
                      ),
                    ),
                  ),
                ),
            )
          : h(
              "div",
              null,
              ...platforms.map((x) =>
                field(x.label || x.package, x.installed ? "已安装" : "未安装"),
              ),
              !platforms.length && h("small", null, "未检测到平台适配器"),
              h("div", { className: "ab-label" }, "启动检查"),
              data.overviewError ||
                (p &&
                  h(
                    "div",
                    null,
                    field(
                      "项目依赖",
                      p.dependenciesComplete ? "已就绪" : "待补齐",
                    ),
                    ...(data.missing || []).map((name) =>
                      h(
                        "small",
                        { key: name, style: { display: "block" } },
                        name,
                      ),
                    ),
                    field("启动脚本", scripts.join(" · ")),
                    field("PM2", p.pm2Configured ? "已配置" : "未配置"),
                  )),
            ),
        h(
          "details",
          { style: { paddingBlock: 5, borderTop: line, borderBottom: line } },
          h(
            "summary",
            { style: { cursor: "pointer" } },
            h("span", { className: "ab-caret" }, icon("down", 13)),
            " 项目与环境 · ",
            p?.name || data.name,
            " ",
            p?.version,
          ),
          h(
            "div",
            { style: card },
            h("small", null, data.root),
            data.overviewError,
            rt && field("实例", rt.instance),
            p && [
              field(
                "运行环境",
                [p.runtime, p.packageManager].filter(Boolean).join(" · "),
              ),
              field("脚本", scripts.join(" · ")),
              field("PM2", p.pm2Configured ? "已配置" : "未配置"),
              field("依赖", p.dependenciesComplete ? "已安装" : "待检查"),
            ],
            ...platforms.map((x) =>
              field(x.label || x.package, x.installed ? "已安装" : "未安装"),
            ),
            ...accounts.map((a, i) =>
              h(
                "div",
                { key: i },
                field(
                  a.platform + " · " + a.botId,
                  a.state === "ready" ? "在线" : a.state,
                ),
                h(
                  "small",
                  { style: hint },
                  "收 ",
                  a.received,
                  " · 发 ",
                  a.sent,
                  " · 失败 ",
                  a.failure,
                ),
              ),
            ),
          ),
        ),
      );
    }

    function Plugins({ data, control, overview, inspect }) {
      const [expanded, setExpanded] = useState("");
      useEffect(() => {
        if (inspect) {
          setExpanded(inspect.name);
          setIssuesOnly(true);
          setQuery("");
        }
      }, [inspect]);
      const [query, setQuery] = useState("");
      const [issuesOnly, setIssuesOnly] = useState(false);
      useEffect(() => {
        if (overview) {
          setQuery("");
          setIssuesOnly(false);
        }
      }, [overview]);
      const problemCount = (data.plugins || []).filter(
        (x) => x.enabled && !x.ready,
      ).length;
      const key = "alx.robot.pinned:" + data.root;
      const [pin, setPin] = useState(() => {
        try {
          return window.localStorage.getItem(key) || "";
        } catch {
          return "";
        }
      });
      function togglePin(name) {
        const next = pin === name ? "" : name;
        setPin(next);
        try {
          if (next) window.localStorage.setItem(key, next);
          else window.localStorage.removeItem(key);
        } catch {
          /* Private browsing may only allow in-memory pinning. */
        }
      }
      const local = new Map((data.packages || []).map((p) => [p.name, p]));
      const all = new Map(local);
      for (const item of data.plugins || []) all.set(item.name, item);
      const rank = (pkg) =>
        pkg.name === inspect?.name && issuesOnly
          ? -1
          : pkg.name === pin
            ? 0
            : pkg.enabled && !pkg.ready
              ? 1
              : 2;
      const list = Array.from(all.values())
        .sort((a, b) => rank(a) - rank(b))
        .filter(
          (p) =>
            (!issuesOnly || !problemCount || (p.enabled && !p.ready)) &&
            p.name.toLowerCase().includes(query.trim().toLowerCase()),
        );
      const selected = all.get(pin);
      function entry(pkg) {
        const disk = local.get(pkg.name);
        const live = typeof pkg.ready === "boolean";
        const state = live
          ? pkg.ready
            ? "已就绪"
            : pkg.enabled
              ? pkg.status === "failed"
                ? "加载失败"
                : "待检查"
              : "未启用"
          : pkg.valid
            ? "本地"
            : "清单异常";
        const reload =
          window.parent !== window &&
          live &&
          pkg.enabled &&
          pkg.name !== "main";
        return h(
          "div",
          { key: pkg.name, style: { borderBottom: line } },
          h(
            "div",
            { className: "ab-line" },
            h(
              "button",
              {
                className: "ab-summary",
                "aria-expanded": expanded === pkg.name,
                title: pkg.name,
                "aria-label": "查看插件 " + pkg.name,
                onClick: () =>
                  setExpanded(expanded === pkg.name ? "" : pkg.name),
              },
              h("i", null, icon("package", 17)),
              h(
                "span",
                null,
                h("b", null, pkg.name),
                h(
                  "small",
                  null,
                  [
                    pkg.version,
                    live ? pkg.commands + " 条指令" : "",
                    live && pkg.loadedEntry ? "已加载" : "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ),
              ),
              h(
                "small",
                {
                  style: {
                    whiteSpace: "nowrap",
                    color:
                      pkg.status === "failed"
                        ? "var(--bad)"
                        : pkg.ready
                          ? "var(--ok)"
                          : muted,
                  },
                },
                state,
              ),
              h("i", { className: "ab-caret" }, icon("down", 12)),
            ),
            h(
              "button",
              {
                className: "ab-icon",
                title: pin === pkg.name ? "取消固定" : "固定到概览",
                "aria-label": pin === pkg.name ? "取消固定" : "固定到概览",
                "aria-pressed": pin === pkg.name,
                style: { color: pin === pkg.name ? accent : muted },
                onClick: () => togglePin(pkg.name),
              },
              icon("pin"),
            ),
            reload &&
              data.runtime?.reloadSupported &&
              data.runtime.instance &&
              control.action("重载", "reload", pkg.name),
          ),
          expanded === pkg.name &&
            h(
              "div",
              { style: card },
              h(
                "strong",
                { style: { display: "block", marginBottom: 4 } },
                pkg.name,
              ),
              disk && h("small", null, disk.path),
              live &&
                disk?.version &&
                pkg.version &&
                disk.version !== pkg.version &&
                h("p", null, "本地版本 ", disk.version, " 与运行版本不同"),
              pkg.advice && h("p", null, pkg.advice),
              reload &&
                !data.runtime?.reloadSupported &&
                h("small", null, "当前实例不支持热重载"),
            ),
        );
      }
      if (overview)
        return (
          pin &&
          h(
            "div",
            null,
            h("div", { className: "ab-label" }, "关注插件"),
            selected
              ? entry(selected)
              : h(
                  "button",
                  { style: button, onClick: () => togglePin(pin) },
                  "找不到插件 · 取消固定",
                ),
          )
        );
      return h(
        "div",
        null,
        h("input", {
          type: "search",
          "aria-label": "搜索插件",
          placeholder: "搜索插件名称",
          value: query,
          onChange: (e) => setQuery(e.target.value),
          style: {
            ...button,
            width: "100%",
            marginBlock: 12,
            height: 32,
            cursor: "text",
          },
        }),
        h(
          "div",
          { style: hint },
          data.packagesError ||
            data.pluginError ||
            (data.plugins?.length
              ? data.plugins.filter((x) => x.ready).length +
                " 已就绪 · " +
                all.size +
                " 个插件"
              : "本地清单 · " + all.size + " 个插件"),
        ),
        (issuesOnly || problemCount > 0) &&
          h(
            "button",
            {
              style: { ...button, marginBlock: 7, color: "var(--bad)" },
              "aria-pressed": issuesOnly,
              onClick: () => setIssuesOnly(!issuesOnly),
            },
            issuesOnly ? "显示全部插件" : "只看待检查 · " + problemCount,
          ),
        list.length
          ? list.map(entry)
          : h(
              "div",
              { className: "ab-empty" },
              query ? "未找到匹配的插件" : "暂无插件",
            ),
      );
    }

    function Timeline({ messages, fresh }) {
      const [filter, setFilter] = useState("");
      const [limit, setLimit] = useState(8);
      const filtered = messages.filter(
        (m) =>
          !filter ||
          (filter === "errors"
            ? failed(m)
            : m.steps?.some((s) => s.plugin === filter)),
      );
      const plugins = [
        ...new Set(
          messages.flatMap((m) =>
            (m.steps || []).map((s) => s.plugin).filter(Boolean),
          ),
        ),
      ];
      return h(
        "div",
        null,
        h(
          "select",
          {
            style: { ...button, width: "100%", marginBlock: 9 },
            value: filter,
            "aria-label": "筛选消息",
            onChange: (e) => {
              setFilter(e.target.value);
              setLimit(8);
            },
          },
          h("option", { value: "" }, "全部追踪 · " + messages.length),
          h(
            "option",
            { value: "errors" },
            "仅看异常 · " + messages.filter(failed).length,
          ),
          ...plugins.map((name) =>
            h("option", { key: name, value: name }, name),
          ),
        ),
        filtered.length
          ? filtered.slice(0, limit).map((message) =>
              h(Trace, {
                key: message.id,
                message,
                fresh: fresh.has(message.id),
              }),
            )
          : "暂无匹配的消息追踪",
        filtered.length > limit &&
          h(
            "button",
            { style: button, onClick: () => setLimit((n) => n + 8) },
            "查看更多",
          ),
      );
    }

    function Toolbar({
      data,
      control,
      paused,
      watch,
      updated,
      refresh,
      view,
      choose,
    }) {
      const [open, setOpen] = useState(false);
      const anchor = useRef(null);
      const rt = data.runtime;
      const mode =
        rt?.manager === "pm2" ? "PM2" : rt?.kind === "dev" ? "开发" : "前台";
      useEffect(() => {
        if (!open) return;
        const close = (e) => {
          if (!anchor.current?.contains(e.target)) setOpen(false);
        };
        const escape = (e) => {
          if (e.key === "Escape") {
            setOpen(false);
            anchor.current?.querySelector("button")?.focus();
          }
        };
        document.addEventListener("pointerdown", close, true);
        document.addEventListener("keydown", escape, true);
        return () => {
          document.removeEventListener("pointerdown", close, true);
          document.removeEventListener("keydown", escape, true);
        };
      }, [open]);
      const settings = (label, section) =>
        h(
          "button",
          {
            onClick: () => {
              setOpen(false);
              window.parent.postMessage(
                { type: "alx:dsh-open-runtime", root: data.root, section },
                window.location.origin,
              );
            },
          },
          label,
        );
      const nav = (key, label, count) =>
        h(
          "button",
          {
            "aria-pressed": view === key,
            onClick: () => {
              setOpen(false);
              choose(key);
            },
          },
          label,
          count != null && h("span", { className: "ab-count" }, count),
        );
      const count = new Set(
        [...(data.packages || []), ...(data.plugins || [])].map((p) => p.name),
      ).size;
      return h(
        "header",
        { className: "ab-head" },
        h(
          "div",
          { className: "ab-title" },
          h("div", { className: "ab-logo" }, icon("bot", 21)),
          h(
            "div",
            { className: "ab-name" },
            h("strong", { title: data.root }, data.name || "机器人"),
            h(
              "small",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  flexWrap: "wrap",
                },
              },
              h(
                "span",
                { style: { color: rt ? "var(--ok)" : muted } },
                rt ? "● 运行中" : data.stopped ? "○ 未启动" : "状态未知",
              ),
              rt
                ? " · " + mode + " · PID " + rt.pid
                : [data.overview?.runtime, data.overview?.packageManager]
                    .filter(Boolean)
                    .join(" · "),
            ),
          ),
          h(
            "button",
            {
              className: "ab-icon",
              disabled: !!watch,
              title: "刷新状态",
              "aria-label": "刷新状态",
              onClick: refresh,
            },
            icon("refresh", 16),
          ),
          window.parent !== window &&
            data.root &&
            h(
              "div",
              { ref: anchor },
              h(
                "button",
                {
                  className: "ab-icon",
                  "aria-label": "更多操作",
                  "aria-expanded": open,
                  onClick: () => setOpen(!open),
                },
                icon("more", 18),
              ),
              open &&
                h(
                  "div",
                  { className: "ab-menu", onClick: () => setOpen(false) },
                  data.stopped && control.action("开发启动", "dev"),
                  data.stopped && control.action("PM2 启动", "pm2"),
                  settings("平台配置", "config"),
                  settings("插件背包", "backpack"),
                ),
            ),
        ),
        window.parent !== window &&
          data.root &&
          h(
            "div",
            { className: "ab-actions" },
            data.stopped && control.action("启动", "start", "", true),
            rt?.instance && control.action("重启", "restart"),
            rt?.instance && control.action("停止", "stop"),
          ),
        control.feedback &&
          h(
            "div",
            {
              role: "status",
              className: "ab-notice",
              style: { color: control.feedback.failed ? "var(--bad)" : accent },
            },
            h("span", null, control.feedback.message),
            control.feedback.done &&
              h(
                "button",
                {
                  className: "ab-icon",
                  title: "关闭提示",
                  "aria-label": "关闭提示",
                  onClick: control.dismiss,
                },
                "×",
              ),
          ),
        h(
          "nav",
          { className: "ab-nav", "aria-label": "机器人视图" },
          nav("home", "概览"),
          nav("plugins", "插件", count),
          nav("messages", "消息", data.messages?.length || 0),
        ),
      );
    }

    function Panel() {
      const [view, setView] = useState("home");
      const [inspect, setInspect] = useState(null);

      const scroll = useRef(null);
      const positions = useRef({});
      function choose(key) {
        if (scroll.current) positions.current[view] = scroll.current.scrollTop;
        setView(key);
      }
      useEffect(() => {
        if (scroll.current)
          scroll.current.scrollTop = positions.current[view] || 0;
      }, [view]);

      const [paused, setPaused] = useState(false);
      const [fresh, setFresh] = useState(new Set());
      const [updated, setUpdated] = useState(null);
      const [data, setData] = useState(null);
      const lastInstance = useRef(null);
      const [refresh, setRefresh] = useState(0);
      const control = useControl(data, () => {
        setPaused(false);
        setWatch(null);
        setNote("");
        setRefresh((n) => n + 1);
      });
      const [watch, setWatch] = useState(null);
      const [note, setNote] = useState("");
      useEffect(() => {
        if (paused) return;
        const controller = new AbortController();
        let timer;
        let baseline;

        async function read() {
          let snapshot;
          try {
            const response = await fetch("/alemonx/robot", {
              cache: "no-store",
              signal: controller.signal,
            });
            if (!response.ok) throw new Error();
            snapshot = await response.json();
          } catch {
            if (controller.signal.aborted) return;
            snapshot = { error: "无法连接 ALemonX，请从工作台重新打开 dsh。" };
          }
          if (controller.signal.aborted) return;
          setUpdated(new Date());
          setData(snapshot);
          if (!watch && snapshot.runtime?.instance !== lastInstance.current) {
            setFresh(new Set());
            setNote("");
          }
          lastInstance.current = snapshot.runtime?.instance;
          if (snapshot.standalone) return;
          if (!watch) {
            timer = setTimeout(read, snapshot.runtime ? 12000 : 4000);
            return;
          }
          if (snapshot.error || snapshot.runtime?.instance !== watch.instance) {
            setNote("诊断中断或实例已切换，请重新检查。");
          } else if (!baseline) {
            baseline = new Set((snapshot.messages || []).map((m) => m.id));
            setNote("请向机器人发送测试消息，正在等待新追踪…");
            timer = setTimeout(read, 2000);
            return;
          } else if (snapshot.messages?.some((m) => !baseline.has(m.id))) {
            setFresh(
              new Set(
                snapshot.messages
                  .filter((m) => !baseline.has(m.id))
                  .map((m) => m.id),
              ),
            );
            setNote("已发现新增追踪，请按时间和编号核对。");
          } else if (Date.now() >= watch.end) {
            setNote("60 秒内未观察到新的已完成消息。");
          } else {
            timer = setTimeout(read, 2000);
            return;
          }
          setWatch(null);
        }
        read();
        return () => {
          controller.abort();
          clearTimeout(timer);
        };
      }, [refresh, watch, paused]);

      const messages = [...(data?.messages || [])].sort(
        (a, b) => b.time - a.time,
      );
      const runtime = data?.runtime;
      if (data?.standalone)
        return h(
          "section",
          { style: { padding: 16, lineHeight: 1.7 } },
          h("strong", null, "独立工作区"),
          h("p", null, "可以直接使用 dsh 对话、编写代码和管理文件。"),
          h(
            "p",
            null,
            "从工作台打开机器人项目后，这里会显示项目概览与消息联调。",
          ),
        );
      if (!data) return h("div", { style: card }, "正在读取机器人状态…");
      const overview = view === "home";
      const showMessages = () => {
        choose("messages");
      };

      const broken = (runtime ? data.plugins || [] : []).filter(
        (p) => p.enabled && !p.ready,
      );
      function wait() {
        setPaused(false);
        setFresh(new Set());
        setNote("");
        setWatch(
          watch
            ? null
            : { instance: runtime.instance, end: Date.now() + 60000 },
        );
      }
      return h(
        "section",
        { className: "alx-bot", "aria-label": "机器人工作台" },
        h("style", null, css),
        h(Toolbar, {
          data,
          control,
          paused,
          watch,
          updated,
          view,
          choose,
          refresh: () => {
            setPaused(false);
            setNote("");
            setRefresh((n) => n + 1);
          },
        }),
        h(
          "div",
          { ref: scroll, className: "ab-body" },
          data.error &&
            h("div", { className: "ab-notice", role: "alert" }, data.error),
          overview &&
            data.root &&
            h(Overview, { key: data.root, data, control }),
          overview &&
            broken.length > 0 &&
            h(
              "button",
              {
                className: "ab-alert",
                onClick: () => {
                  positions.current.plugins = 0;
                  setInspect({ name: broken[0].name });
                  choose("plugins");
                },
              },
              icon("package", 17),
              h(
                "span",
                null,
                h("strong", null, broken[0].name),
                broken.length > 1
                  ? broken.length + " 个插件需要检查"
                  : broken[0].status === "failed"
                    ? "加载失败"
                    : "运行状态待检查",
              ),
              "检查 ›",
            ),
          data.root &&
            h(
              "div",
              { hidden: view === "messages" },
              h(Plugins, { key: data.root, data, control, overview, inspect }),
            ),
          overview &&
            h(
              "div",
              null,
              h(
                "div",
                { className: "ab-label" },
                "最近消息",
                h(
                  "div",
                  { style: row },
                  runtime &&
                    !data.error &&
                    h(
                      "button",
                      {
                        onClick: () => {
                          showMessages();
                          if (!watch) wait();
                        },
                      },
                      icon("chat", 13),
                      watch ? "等待中" : "联调",
                    ),
                  h("button", { onClick: showMessages }, "全部 →"),
                ),
              ),
              messages.length
                ? messages.slice(0, 5).map((m) =>
                    h(Trace, {
                      key: m.id,
                      message: m,
                      fresh: fresh.has(m.id),
                    }),
                  )
                : h(
                    "div",
                    { className: "ab-no-events" },
                    icon("chat", 22),
                    data.stopped
                      ? "启动后可在这里查看消息处理结果。"
                      : "暂无已完成的消息",
                    runtime &&
                      !data.error &&
                      h(
                        "div",
                        null,
                        h(
                          "button",
                          {
                            style: button,
                            onClick: () => {
                              showMessages();
                              if (!watch) wait();
                            },
                          },
                          watch ? "查看等待进度" : "等待新消息",
                        ),
                      ),
                  ),
            ),
          h(
            "div",
            { hidden: view !== "messages" },
            runtime && !data.error
              ? h(
                  "div",
                  null,
                  h(
                    "div",
                    { className: "ab-tools" },
                    h(
                      "button",
                      { style: primary, "data-main": true, onClick: wait },
                      icon("chat"),
                      watch ? "停止等待" : "等待新消息",
                    ),
                    h(
                      "button",
                      {
                        style: button,
                        disabled: !!watch,
                        onClick: () => setPaused(!paused),
                      },
                      paused ? "继续刷新" : "暂停刷新",
                    ),
                  ),
                  (note || watch) &&
                    h(
                      "div",
                      { role: "status", className: "ab-notice" },
                      note || "正在核对实例…",
                    ),
                  h(Timeline, { key: runtime.instance, messages, fresh }),
                )
              : data.stopped &&
                  h(
                    "div",
                    { className: "ab-empty" },
                    icon("chat", 26),
                    h("p", null, "启动机器人后，发送测试消息查看处理步骤。"),
                  ),
          ),
        ),
        h(
          "footer",
          { className: "ab-foot" },
          h(
            "span",
            null,
            paused ? "已暂停" : watch ? "等待新消息中" : "自动刷新",
          ),
          updated && h("time", null, "更新于 ", updated.toLocaleTimeString()),
        ),
      );
    }

    return {
      inject: ["sidebarRightTabs", "slots"],
      apply(ctx) {
        ctx.effect(() =>
          ctx.sidebarRightTabs.register({
            id,
            kind: "alemonx-robot",
            title,
            guide: [
              {
                id: "robot",
                order: 15,
                title,
                description: () => "查看账号连接、启动检查、插件和消息追踪",
              },
            ],
          }),
        );
        for (const [name, component] of [
          ["sidebar.right.pane.tab", Panel],
          ["sidebar.right.pane.tab.title", title],
        ]) {
          ctx.effect(() =>
            ctx.slots.inject(name, () =>
              ctx.slots.register({ name, key: id }, component),
            ),
          );
        }
      },
    };
  },
});
