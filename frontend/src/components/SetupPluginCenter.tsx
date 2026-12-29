import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type SyntheticEvent
} from 'react'
import cn from 'classnames'
import { Loader2, Upload } from './icons'
import { bridge } from './nativeWindow'
import {
  HostPluginAlert,
  HostPluginModal,
  HostUiToasts,
  PluginWebviewWindow,
  type HostToast,
  type HostUiRequest,
  type HostWebview
} from './PluginHostUi'
import { type SetupPlugin } from '../store/workspaceApi'
import { DirectoryPicker } from './DirectoryPicker'
import { stableHash } from './dashboardWindowUtils'

export function SetupPluginCenter({
  plugin,
  onOpenBrowserTab,
  onCloseBrowserTab
}: {
  plugin: SetupPlugin
  onOpenBrowserTab: (url: string, tabID: string) => void
  onCloseBrowserTab: (tabID: string) => void
}) {
  // A setup plugin's interface is its panel page, served same-origin by alx.
  // The declarative action-list model was removed; the panel calls the plugin's
  // action forward API itself.
  const hasPanel = Boolean(plugin.web && plugin.runnable && !plugin.online)
  const theme = document.documentElement.dataset.theme ?? 'light'
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [finderRequest, setFinderRequest] = useState<{
    requestId: string
    kind: 'directory' | 'file'
    title: string
    multiple: boolean
    source?: Window
  } | null>(null)
  const panelSrc =
    plugin.developmentSource && plugin.developmentWebProxy
      ? `/api/v1/setup/plugins/development/${plugin.id}/web/?theme=${theme}`
      : `/api/v1/setup/plugins/web/${plugin.id}/index.html?theme=${theme}`
  const postHostResult = useCallback(
    (
      type: string,
      requestId: string,
      result: Record<string, unknown>,
      target?: Window | null
    ) => {
      const win = target ?? iframeRef.current?.contentWindow
      win?.postMessage(
        {
          source: 'alx-parent',
          type,
          requestId,
          ...result
        },
        window.location.origin
      )
    },
    []
  )
  const [hostWebviews, setHostWebviews] = useState<HostWebview[]>([])
  const hostWebviewsRef = useRef<HostWebview[]>([])
  const browserWebviewIDs = useRef(new Set<string>())
  const webviewFrames = useRef(new Map<string, Window>())
  const hostWebviewLayer = useRef(1080)
  const [uiDialogQueue, setUiDialogQueue] = useState<HostUiRequest[]>([])
  const uiDialogQueueRef = useRef<HostUiRequest[]>([])
  const [activeModalBusy, setActiveModalBusy] = useState(false)
  const [uiToasts, setUiToasts] = useState<HostToast[]>([])
  useEffect(() => {
    hostWebviewsRef.current = hostWebviews
  }, [hostWebviews])
  useEffect(() => {
    uiDialogQueueRef.current = uiDialogQueue
  }, [uiDialogQueue])
  useEffect(() => {
    const forgetClosedBrowserTab = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id
      if (typeof id === 'string') browserWebviewIDs.current.delete(id)
    }
    const channel = bridge ? new BroadcastChannel('alx-native-browser') : null
    channel?.addEventListener('message', event => {
      if (typeof event.data?.id === 'string')
        browserWebviewIDs.current.delete(event.data.id)
    })
    window.addEventListener('alx-browser-tab-closed', forgetClosedBrowserTab)
    return () => {
      channel?.close()
      window.removeEventListener(
        'alx-browser-tab-closed',
        forgetClosedBrowserTab
      )
    }
  }, [])
  const activeUiDialog = uiDialogQueue[0] ?? null
  useEffect(() => {
    setActiveModalBusy(false)
  }, [activeUiDialog?.requestId])
  const registerWebviewFrame = useCallback((id: string, win: Window | null) => {
    const frames = webviewFrames.current
    if (win) frames.set(id, win)
    else frames.delete(id)
  }, [])
  useEffect(() => {
    const receivePluginBridgeMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const sourceWindow = event.source as Window | null
      const isMainFrame = sourceWindow === iframeRef.current?.contentWindow
      let sourceWebviewId: string | null = null
      if (!isMainFrame && sourceWindow) {
        for (const [id, win] of webviewFrames.current) {
          if (win === sourceWindow) {
            sourceWebviewId = id
            break
          }
        }
      }
      if (!isMainFrame && !sourceWebviewId) return
      const value = event.data as {
        source?: string
        type?: string
        requestId?: string
        pluginId?: string
        pickerId?: string
        webviewId?: string
        webview?: {
          title?: string
          src?: string
          kind?: string
          width?: number
          height?: number
        }
        ui?: {
          kind?: 'alert' | 'message' | 'modal' | 'notification' | 'set-busy'
          busy?: boolean
          title?: string
          message?: string
          confirmText?: string
          cancelText?: string
          type?: 'info' | 'success' | 'warning' | 'error'
          duration?: number
        }
      }
      if (
        value?.source !== 'alx-setup-plugin' ||
        !value.requestId ||
        value.pluginId !== plugin.id
      )
        return
      const requestId = value.requestId
      if (value.type === 'finder-request') {
        if (!value.pickerId) return
        if (finderRequest) {
          postHostResult(
            'finder-result',
            requestId,
            { error: '已有一个 Finder 选择正在进行。' },
            sourceWindow
          )
          return
        }
        void fetch('/api/v1/system/capabilities/finder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pluginId: plugin.id,
            pickerId: value.pickerId
          })
        })
          .then(async response => {
            const body = (await response.json()) as {
              error?: string
              kind?: 'directory' | 'file'
              title?: string
              multiple?: boolean
            }
            if (
              !response.ok ||
              (body.kind !== 'directory' && body.kind !== 'file')
            )
              throw new Error(body.error || 'Finder 请求无效。')
            setFinderRequest({
              requestId,
              kind: body.kind,
              title: body.title || '选择位置',
              multiple: body.multiple === true,
              source: event.source as Window
            })
          })
          .catch(reason =>
            postHostResult(
              'finder-result',
              requestId,
              {
                error:
                  reason instanceof Error
                    ? reason.message
                    : 'Finder 请求未完成。'
              },
              sourceWindow
            )
          )
        return
      }
      if (value.type === 'webview-request') {
        if (!isMainFrame) {
          postHostResult(
            'webview-result',
            requestId,
            { ok: false, error: '仅插件主页可管理 WebView。' },
            sourceWindow
          )
          return
        }
        const webview = value.webview
        if (
          !webview ||
          typeof webview.src !== 'string' ||
          typeof webview.title !== 'string'
        ) {
          postHostResult(
            'webview-result',
            requestId,
            { ok: false, error: 'WebView 参数无效。' },
            sourceWindow
          )
          return
        }
        const isStatic = webview.kind === 'static'
        if (
          hostWebviewsRef.current.length + browserWebviewIDs.current.size >=
          8
        ) {
          postHostResult(
            'webview-result',
            requestId,
            { ok: false, error: '该插件打开的 WebView 数量已达上限（8 个）。' },
            sourceWindow
          )
          return
        }
        if (!isStatic) {
          browserWebviewIDs.current.add(requestId)
          onOpenBrowserTab(webview.src, requestId)
          window.requestAnimationFrame(() =>
            postHostResult(
              'webview-result',
              requestId,
              { ok: true, id: requestId },
              sourceWindow
            )
          )
          return
        }
        const offset = (hostWebviewsRef.current.length % 6) * 32
        const keySrc = webview.src.replace(/[?&]theme=[^&#]*/g, '')
        const item: HostWebview = {
          id: requestId,
          title: webview.title,
          src: isStatic
            ? webview.src +
              (webview.src.includes('?') ? '&' : '?') +
              `theme=${encodeURIComponent(theme)}`
            : webview.src,
          kind: 'static',
          width: Math.max(480, Math.min(1600, Number(webview.width) || 960)),
          height: Math.max(420, Math.min(1200, Number(webview.height) || 680)),
          left: 120 + offset,
          top: 96 + Math.round(offset * 0.875),
          storageKey: `alx:plugin-webview:${plugin.id}:${stableHash(keySrc)}`,
          minimized: false,
          zIndex: ++hostWebviewLayer.current
        }
        setHostWebviews(list => [...list, item])
        window.requestAnimationFrame(() =>
          postHostResult(
            'webview-result',
            requestId,
            { ok: true, id: requestId },
            sourceWindow
          )
        )
        return
      }
      if (value.type === 'webview-close-request') {
        if (!isMainFrame) {
          postHostResult(
            'webview-close-result',
            requestId,
            { ok: false, error: '仅插件主页可管理 WebView。' },
            sourceWindow
          )
          return
        }
        const webviewId =
          typeof value.webviewId === 'string' && value.webviewId
            ? value.webviewId
            : ''
        const current = hostWebviewsRef.current
        const next = webviewId
          ? current.filter(item => item.id !== webviewId)
          : []
        let browserClosed = 0
        if (webviewId) {
          if (browserWebviewIDs.current.delete(webviewId)) {
            onCloseBrowserTab(webviewId)
            browserClosed = 1
          }
        } else {
          const ids = [...browserWebviewIDs.current]
          browserWebviewIDs.current.clear()
          ids.forEach(onCloseBrowserTab)
          browserClosed = ids.length
        }
        setHostWebviews(next)
        postHostResult(
          'webview-close-result',
          requestId,
          { ok: true, closed: current.length - next.length + browserClosed },
          sourceWindow
        )
        return
      }
      if (value.type === 'ui-request') {
        const ui = value.ui
        if (!ui || typeof ui.kind !== 'string') return
        const kind = ui.kind
        if (kind === 'set-busy') {
          const active = uiDialogQueueRef.current[0]
          if (active?.kind !== 'modal') {
            postHostResult(
              'ui-result',
              requestId,
              { ok: false, error: '当前没有可更新的确认弹窗。' },
              sourceWindow
            )
          } else {
            setActiveModalBusy(ui.busy === true)
            postHostResult('ui-result', requestId, { ok: true }, sourceWindow)
          }
          return
        }
        if (kind === 'alert' || kind === 'modal') {
          if (uiDialogQueueRef.current.length >= 8) {
            postHostResult(
              'ui-result',
              requestId,
              { ok: false, error: '宿主弹窗队列已达上限（8 个）。' },
              sourceWindow
            )
            return
          }
          setUiDialogQueue(list => [
            ...list,
            {
              requestId,
              kind,
              source: sourceWindow ?? undefined,
              title: ui.title,
              message: ui.message,
              confirmText: ui.confirmText,
              cancelText: ui.cancelText
            }
          ])
          return
        }
        if (kind === 'message' || kind === 'notification') {
          const toastKind: HostToast['kind'] = kind
          const fallback = toastKind === 'message' ? 4000 : 6000
          const duration = Math.max(
            1500,
            Math.min(15000, Number(ui.duration) || fallback)
          )
          const toastType: HostToast['type'] =
            ui.type === 'success' ||
            ui.type === 'warning' ||
            ui.type === 'error'
              ? ui.type
              : 'info'
          setUiToasts(list => {
            const next = [
              ...list,
              {
                id: requestId,
                kind: toastKind,
                type: toastType,
                title: ui.title,
                message: ui.message,
                duration
              }
            ]
            const sameKind = next.filter(toast => toast.kind === kind)
            return sameKind.length > 5
              ? next.filter(toast => toast.id !== sameKind[0].id)
              : next
          })
          postHostResult('ui-result', requestId, { ok: true }, sourceWindow)
          return
        }
        postHostResult(
          'ui-result',
          requestId,
          { ok: false, error: '不支持的宿主 UI 组件。' },
          sourceWindow
        )
      }
    }
    window.addEventListener('message', receivePluginBridgeMessage)
    return () =>
      window.removeEventListener('message', receivePluginBridgeMessage)
  }, [
    finderRequest,
    onCloseBrowserTab,
    onOpenBrowserTab,
    plugin.id,
    postHostResult,
    theme
  ])
  const applyScrollbarTheme = (event: SyntheticEvent<HTMLIFrameElement>) => {
    const document = event.currentTarget.contentDocument
    if (!document || document.head.querySelector('[data-alx-scrollbar-theme]'))
      return
    const style = document.createElement('style')
    style.dataset.alxScrollbarTheme = 'true'
    style.textContent = `
      html { scrollbar-color: rgb(148 163 184 / 0.55) transparent; scrollbar-width: thin; }
      ::-webkit-scrollbar { width: 10px; height: 10px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: rgb(148 163 184 / 0.42); border: 3px solid transparent; border-radius: 999px; background-clip: padding-box; }
      ::-webkit-scrollbar-thumb:hover { background-color: rgb(100 116 139 / 0.7); }
      ::-webkit-scrollbar-corner { background: transparent; }
    `
    document.head.append(style)
  }

  const activeUiDialogKind = activeUiDialog?.kind
  const dismissUiDialog = (result: Record<string, unknown>) => {
    const active = uiDialogQueue[0]
    if (active)
      postHostResult('ui-result', active.requestId, result, active.source)
    setUiDialogQueue(list => list.slice(1))
  }

  return (
    <>
      <section className="setup-plugin-panel">
        {hasPanel ? (
          <iframe
            ref={iframeRef}
            className="setup-plugin-panel-frame"
            src={panelSrc}
            title={`${plugin.name} 界面`}
            onLoad={applyScrollbarTheme}
          />
        ) : (
          <div className="setup-plugin-panel-missing grid gap-2">
            <strong className="text-sm text-slate-700 dark:text-slate-200">
              此插件需要面板页
            </strong>
            <p className="m-0 text-xs leading-5 text-slate-500">
              {plugin.online
                ? '该插件由在线目录识别，安装到本机后才能打开其界面。'
                : '插件清单未声明 web 目录，或缺少可用的执行器，因此无法展示界面。'}
            </p>
          </div>
        )}
        <DirectoryPicker
          open={finderRequest !== null}
          title={finderRequest?.title ?? '选择位置'}
          multiple={finderRequest?.multiple ?? false}
          priority
          includeFiles={finderRequest?.kind === 'file'}
          selectionMode={finderRequest?.kind === 'file' ? 'file' : 'directory'}
          onClose={() => {
            if (finderRequest)
              postHostResult(
                'finder-result',
                finderRequest.requestId,
                { error: '已取消选择。' },
                finderRequest.source
              )
            setFinderRequest(null)
          }}
          onSelect={paths => {
            if (finderRequest)
              postHostResult(
                'finder-result',
                finderRequest.requestId,
                { paths },
                finderRequest.source
              )
            setFinderRequest(null)
          }}
        />
      </section>
      {hostWebviews.map(webview => (
        <PluginWebviewWindow
          key={webview.id}
          webview={webview}
          onFrame={registerWebviewFrame}
          onClose={() =>
            setHostWebviews(list => list.filter(item => item.id !== webview.id))
          }
          onMinimize={() =>
            setHostWebviews(list =>
              list.map(item =>
                item.id === webview.id
                  ? { ...item, minimized: !item.minimized }
                  : item
              )
            )
          }
          onActivate={() =>
            setHostWebviews(list =>
              list.map(item =>
                item.id === webview.id
                  ? { ...item, zIndex: ++hostWebviewLayer.current }
                  : item
              )
            )
          }
        />
      ))}
      <HostPluginAlert
        open={activeUiDialogKind === 'alert'}
        title={activeUiDialog?.title ?? ''}
        message={activeUiDialog?.message ?? ''}
        confirmText={activeUiDialog?.confirmText}
        onClose={() => dismissUiDialog({ ok: true })}
      />
      <HostPluginModal
        request={activeUiDialogKind === 'modal' ? activeUiDialog : null}
        busy={activeModalBusy}
        onConfirm={() => dismissUiDialog({ ok: true, confirmed: true })}
        onCancel={() => dismissUiDialog({ ok: true, confirmed: false })}
      />
      <HostUiToasts
        toasts={uiToasts}
        onDismiss={id =>
          setUiToasts(list => list.filter(toast => toast.id !== id))
        }
      />
    </>
  )
}
// PluginUploadDropzone is a fixed-size drag-and-drop / click upload control
// shared by the system plugin center and the robot backpack. It only forwards
// one selected file; the caller owns validation, upload and error reporting.
export function PluginUploadDropzone({
  label,
  hint,
  busy,
  onFile
}: {
  label: string
  hint: string
  busy: boolean
  onFile: (file: File) => void
}) {
  const inputID = useId()
  const [dragOver, setDragOver] = useState(false)
  return (
    <div
      className="grid"
      onDragOver={event => {
        event.preventDefault()
        if (!busy) setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={event => {
        event.preventDefault()
        setDragOver(false)
        if (busy) return
        const file = event.dataTransfer.files?.[0] ?? null
        if (file) onFile(file)
      }}
    >
      <input
        className="peer sr-only"
        id={inputID}
        type="file"
        accept=".zip,.tar.gz,.tgz,application/zip,application/gzip"
        disabled={busy}
        onChange={event => {
          const file = event.target.files?.[0] ?? null
          event.currentTarget.value = ''
          if (file) onFile(file)
        }}
      />
      <label
        htmlFor={inputID}
        className={cn(
          'flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashed p-3 transition peer-focus-visible:ring-2 peer-focus-visible:ring-(--theme-accent)',
          busy
            ? 'cursor-default border-brand-300 bg-brand-50/60'
            : dragOver
              ? 'border-brand-600 bg-brand-50'
              : 'border-brand-200 bg-brand-50/40 hover:border-brand-600 hover:bg-brand-50'
        )}
      >
        <i className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Upload className="size-4" />
          )}
        </i>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <strong className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
            {busy ? '正在上传…' : label}
          </strong>
          <small className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">
            {hint}
          </small>
        </span>
      </label>
    </div>
  )
}
