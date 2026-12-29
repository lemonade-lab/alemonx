import { Button } from '../../components/Button'
import { robotAppToken } from '../../lib/robotPaths'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Monitor,
  RefreshCw
} from '../../components/icons'
import { DesktopWindow } from '../../components/DesktopWindow'

export function AppEmbed({
  root,
  onClose,
  onMinimize,
  zIndex,
  onActivate,
  minimized,
  appPages,
  selectedAppPageID
}: {
  root: string
  onClose: () => void
  onMinimize: () => void
  zIndex: number
  onActivate: () => void
  minimized: boolean
  appPages: Array<{
    id: string
    name: string
    package: string
    logo?: string
  }>
  selectedAppPageID: string
}) {
  const token = robotAppToken(root)
  const appSrc = `/api/v1/robot/app/${token}/`
  const selectedAppPage = appPages.find(item => item.id === selectedAppPageID)
  const appPageSrc = selectedAppPage
    ? `/api/v1/robot/webview/${token}/${selectedAppPage.id}/`
    : appSrc
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [frameKey, setFrameKey] = useState(0)
  const [frameSrc, setFrameSrc] = useState(appPageSrc)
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
      if (pendingHistoryURLRef.current === url) {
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
    const frameWindow = frameRef.current?.contentWindow
    if (!frameWindow) return
    try {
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
        // Keep the previous host entry even when an application replaces its
        // own route with history.replaceState.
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
      setCanNavigate(false)
    }
  }, [recordFrameNavigation])
  const updateNavigationCapability = () => {
    try {
      const frameWindow = frameRef.current?.contentWindow
      void frameWindow?.history.length
      if (frameWindow) recordFrameNavigation(frameWindow.location.href)
      setCanNavigate(Boolean(frameWindow))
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
    const next = normalizeFrameURL(appPageSrc)
    setFrameSrc(appPageSrc)
    if (historyRef.current.length === 0) {
      historyRef.current = [next]
      historyIndexRef.current = 0
      setHistoryVersion(version => version + 1)
    } else recordFrameNavigation(next)
  }, [appPageSrc, normalizeFrameURL, recordFrameNavigation])
  return (
    <DesktopWindow
      id="app"
      open
      minimized={minimized}
      title="机器人应用"
      subtitle={root || '当前机器人目录'}
      icon={
        <Monitor className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
      }
      onClose={onClose}
      onMinimize={onMinimize}
      zIndex={zIndex}
      onActivate={onActivate}
      initialPosition={{ left: 72, top: 56 }}
      width={980}
      height={680}
      actions={
        <div className="flex items-center gap-1">
          <Button variant="icon" size="inherit"
            className="size-8 p-0"
            disabled={!canNavigate || historyIndexRef.current <= 0}
            onClick={() => navigateFrame(-1)}
            aria-label="应用后退"
            title={canNavigate ? '后退' : '应用页面无法访问宿主历史'}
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
            aria-label="应用前进"
            title={canNavigate ? '前进' : '应用页面无法访问宿主历史'}
          >
            <ArrowRight className="size-4" />
          </Button>
          <Button variant="icon" size="inherit"
            className="size-8 p-0"
            onClick={() => setFrameKey(value => value + 1)}
            aria-label="刷新应用"
            title="刷新应用"
          >
            <RefreshCw className="size-4" />
          </Button>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <iframe
          key={frameKey}
          ref={frameRef}
          className="min-h-0 flex-1 border-0"
          src={frameSrc}
          title={selectedAppPage ? selectedAppPage.name : '机器人应用'}
          onLoad={updateNavigationCapability}
        />
      </div>
    </DesktopWindow>
  )
}
