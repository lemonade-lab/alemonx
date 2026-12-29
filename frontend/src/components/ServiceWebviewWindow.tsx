import { Button } from './Button'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Globe, RefreshCw } from './icons'
import { DesktopWindow } from './DesktopWindow'
import { stableHash } from './dashboardWindowUtils'

export function ServiceWebviewWindow({
  service,
  minimized,
  zIndex,
  onClose,
  onMinimize,
  onActivate
}: {
  service: { title: string; url: string; src: string }
  minimized: boolean
  zIndex: number
  onClose: () => void
  onMinimize: () => void
  onActivate: () => void
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [frameKey, setFrameKey] = useState(0)
  const [frameSrc, setFrameSrc] = useState(service.src)
  const historyRef = useRef<string[]>([])
  const historyIndexRef = useRef(0)
  const pendingHistoryURLRef = useRef<string | null>(null)
  const [, setHistoryVersion] = useState(0)
  const [canNavigate, setCanNavigate] = useState(false)
  const normalizeFrameURL = useCallback((value: string) => {
    try {
      return new URL(value, window.location.href).href
    } catch {
      return value
    }
  }, [])
  const recordFrameNavigation = useCallback(
    (value: string) => {
      const url = normalizeFrameURL(value)
      const pending = pendingHistoryURLRef.current
      if (pending === url) {
        pendingHistoryURLRef.current = null
        setHistoryVersion(version => version + 1)
        return
      }
      const current = historyRef.current[historyIndexRef.current]
      if (current === url) return
      const next = historyRef.current.slice(0, historyIndexRef.current + 1)
      next.push(url)
      historyRef.current = next
      historyIndexRef.current = next.length - 1
      setHistoryVersion(version => version + 1)
    },
    [normalizeFrameURL]
  )
  const installFrameHistoryTracking = useCallback(() => {
    const frame = frameRef.current
    if (!frame) return
    try {
      const frameWindow = frame.contentWindow
      if (!frameWindow) return
      const originalPushState = frameWindow.history.pushState
      const originalReplaceState = frameWindow.history.replaceState
      const sync = () => recordFrameNavigation(frameWindow.location.href)
      frameWindow.history.pushState = function (...args) {
        const result = originalPushState.apply(this, args)
        sync()
        return result
      }
      frameWindow.history.replaceState = function (...args) {
        const result = originalReplaceState.apply(this, args)
        // Treat replacement routes as a new host entry. This preserves the
        // previous path even when an SPA deliberately replaces its URL.
        sync()
        return result
      }
      frameWindow.addEventListener('popstate', sync)
      frameWindow.addEventListener('hashchange', sync)
      return () => {
        frameWindow.history.pushState = originalPushState
        frameWindow.history.replaceState = originalReplaceState
        frameWindow.removeEventListener('popstate', sync)
        frameWindow.removeEventListener('hashchange', sync)
      }
    } catch {
      // Direct LAN services are cross-origin. The browser still allows them
      // to render, but intentionally prevents host-side history inspection.
      setCanNavigate(false)
    }
  }, [recordFrameNavigation])
  const updateNavigationCapability = () => {
    try {
      // The app proxy is same-origin and exposes the iframe history. A direct
      // LAN service is intentionally isolated by the browser, so navigation
      // controls stay disabled instead of pretending to operate on it.
      const frameWindow = frameRef.current?.contentWindow
      void frameWindow?.history.length
      if (frameWindow) recordFrameNavigation(frameWindow.location.href)
      setCanNavigate(Boolean(frameRef.current?.contentWindow))
      installFrameHistoryTracking()
    } catch {
      setCanNavigate(false)
    }
  }
  const navigateFrame = (delta: -1 | 1) => {
    const nextIndex = historyIndexRef.current + delta
    const target = historyRef.current[nextIndex]
    if (!target) return
    historyIndexRef.current = nextIndex
    pendingHistoryURLRef.current = normalizeFrameURL(target)
    setFrameSrc(target)
    setHistoryVersion(version => version + 1)
  }
  useEffect(() => {
    const next = normalizeFrameURL(service.src)
    setFrameSrc(service.src)
    if (historyRef.current.length === 0) {
      historyRef.current = [next]
      historyIndexRef.current = 0
      setHistoryVersion(version => version + 1)
    } else recordFrameNavigation(next)
  }, [normalizeFrameURL, recordFrameNavigation, service.src])
  return (
    <DesktopWindow
      id="service-webview"
      open
      minimized={minimized}
      title={service.title}
      subtitle={service.url}
      icon={
        <Globe className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
      }
      onClose={onClose}
      onMinimize={onMinimize}
      zIndex={zIndex}
      onActivate={onActivate}
      initialPosition={{ left: 88, top: 64 }}
      storageKey={`alx:service-webview:${stableHash(service.url)}`}
      width={980}
      height={680}
      actions={
        <div className="flex items-center gap-1">
          <Button variant="icon" size="inherit"
            className="size-8 p-0"
            disabled={!canNavigate || historyIndexRef.current <= 0}
            onClick={() => navigateFrame(-1)}
            aria-label="后退"
            title={canNavigate ? '后退' : '该服务不支持宿主导航'}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <Button variant="icon" size="inherit"
            className="size-8 p-0"
            disabled={
              !canNavigate ||
              historyIndexRef.current >= historyRef.current.length - 1
            }
            onClick={() => navigateFrame(1)}
            aria-label="前进"
            title={canNavigate ? '前进' : '该服务不支持宿主导航'}
          >
            <ArrowRight className="size-4" />
          </Button>
          <Button variant="icon" size="inherit"
            className="size-8 p-0"
            onClick={() => setFrameKey(value => value + 1)}
            aria-label="刷新服务"
            title="刷新"
          >
            <RefreshCw className="size-4" />
          </Button>
        </div>
      }
    >
      <div className="min-h-0 flex-1 bg-white dark:bg-slate-900">
        <iframe
          key={frameKey}
          ref={frameRef}
          className="h-full w-full border-0"
          src={frameSrc}
          title={`${service.title} 服务预览`}
          referrerPolicy="no-referrer"
          onLoad={updateNavigationCapability}
        />
      </div>
    </DesktopWindow>
  )
}
