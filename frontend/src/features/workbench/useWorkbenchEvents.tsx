import { createTaskRefresh, invalidate } from '../../store/queryClient'
import { useEffect } from 'react'
import { createRandomID } from '../../lib/randomId'
import { setRobotConfig } from '../../store/workspaceStore'
import { useWorkbenchSession } from './useWorkbenchSession'
import { type Props } from './workbenchHelpers'

export function useWorkbenchEvents(
  {
    setLoginDialog,
    opsRefreshTimer,
    eventsRef,
    guideActive,
    navigationFromURL,
    robotListReady,
    root,
    projects,
    changeRobotList,
    location,
    navigate,
    environmentChecked,
    page,
    catalog,
    catalogTitle,
    setCatalogTitle,
    validateRobot,
    section,
    foregroundLogsOpen,
    hasRobotConfig,
    readRobotFile,
    configRevisions,
    developerMode,
    setPage,
    setSection
  }: Pick<
    ReturnType<typeof useWorkbenchSession>,
    | 'setLoginDialog'
    | 'opsRefreshTimer'
    | 'eventsRef'
    | 'guideActive'
    | 'navigationFromURL'
    | 'robotListReady'
    | 'root'
    | 'projects'
    | 'changeRobotList'
    | 'location'
    | 'navigate'
    | 'environmentChecked'
    | 'page'
    | 'catalog'
    | 'catalogTitle'
    | 'setCatalogTitle'
    | 'validateRobot'
    | 'section'
    | 'foregroundLogsOpen'
    | 'hasRobotConfig'
    | 'readRobotFile'
    | 'configRevisions'
    | 'developerMode'
    | 'setPage'
    | 'setSection'
  >,
  { report, checking, onCheck }: Pick<Props, 'report' | 'checking' | 'onCheck'>
) {
  // One durable event gateway owns the Dashboard's robot, ops, system and
  // plugin notifications. Its cursor is carried in the reconnect URL so a
  // temporary network loss replays persisted events before live delivery.
  useEffect(() => {
    const taskRefresh = createTaskRefresh()
    let source: EventSource | null = null
    let retry: number | null = null
    let heartbeat: number | null = null
    let lastEventID = 0
    let failures = 0
    const tabID = createRandomID()
    const channel =
      typeof BroadcastChannel === 'undefined'
        ? null
        : new BroadcastChannel('alx-events')
    let disposed = false
    const broadcast = (message: unknown) => {
      if (!channel || disposed) return
      try {
        channel.postMessage(message)
      } catch (error) {
        // Web Lock acquisition may resolve after effect cleanup, when this
        // channel has already been closed. That late message is obsolete.
        if (!(
          error instanceof DOMException && error.name === 'InvalidStateError'
        ))
          throw error
      }
    }
    const leaseKey = 'alx-events-leader'
    let leader = false
    let releaseWebLock: (() => void) | null = null
    const webLocks = typeof navigator !== 'undefined' && 'locks' in navigator
    const dispatchEnvelope = (envelope: {
      id?: number
      topic?: string
      type?: string
      data?: {
        taskId?: string
        sessionId?: string
        text?: string
        truncated?: boolean
        running?: boolean
        task?: unknown
        root?: string
        Platform?: string
        LoginId?: string
        QRCode?: { url?: string; refreshed?: boolean }
      }
    }) => {
      if (typeof envelope.id === 'number') {
        if (envelope.type === 'system.cursor-expired') lastEventID = 0
        else if (envelope.id > 0 && envelope.id <= lastEventID) return
        else lastEventID = Math.max(lastEventID, envelope.id)
      }
      const payload = envelope.data ?? {}
      if (envelope.topic === 'robot' && envelope.type === 'login.qrcode') {
        const qr = payload.QRCode
        if (payload.root && payload.LoginId && qr?.url) {
          const query = new URLSearchParams({
            root: payload.root,
            loginId: payload.LoginId,
            event: String(envelope.id ?? Date.now())
          })
          setLoginDialog({
            root: payload.root,
            platform: payload.Platform ?? '机器人',
            loginId: payload.LoginId,
            qrURL: `/api/v1/robot/qrcode?${query.toString()}`,
            challengeURL: qr.url,
            refreshed: qr.refreshed === true
          })
        }
      } else if (
        envelope.topic === 'robot' &&
        (envelope.type === 'login.success' ||
          envelope.type === 'connection.ready')
      ) {
        setLoginDialog(current =>
          current && (!payload.root || current.root === payload.root)
            ? null
            : current
        )
      }
      window.dispatchEvent(
        new CustomEvent('alx:unified-event', { detail: envelope })
      )
      if (envelope.topic === 'robot') {
        if (envelope.type === 'task') taskRefresh.schedule()
        else if (envelope.type === 'output' && payload.taskId)
          window.dispatchEvent(
            new CustomEvent('alx:robot-output', {
              detail: {
                taskId: payload.taskId,
                text: payload.text ?? '',
                truncated: payload.truncated === true
              }
            })
          )
        else if (envelope.type === 'terminal.output' && payload.sessionId)
          window.dispatchEvent(
            new CustomEvent('alx:terminal-output', {
              detail: {
                sessionId: payload.sessionId,
                text: payload.text ?? ''
              }
            })
          )
      } else if (envelope.topic === 'ops') {
        if (opsRefreshTimer.current === null)
          opsRefreshTimer.current = window.setTimeout(() => {
            opsRefreshTimer.current = null
            window.dispatchEvent(new CustomEvent('alx:ops-changed'))
          }, 100)
      } else if (envelope.topic === 'plugins') invalidate(['SetupPlugins'])
      if (envelope.type === 'system.update.changed') invalidate(['SetupUpdate'])
      if (envelope.type === 'system.store-recovered') {
        invalidate(['OperationTasks', 'SetupPlugins', 'SetupUpdate'])
        window.dispatchEvent(new CustomEvent('alx:ops-changed'))
      }
      if (envelope.type === 'system.cursor-expired') {
        invalidate(['OperationTasks', 'SetupPlugins'])
        window.dispatchEvent(new CustomEvent('alx:ops-changed'))
      }
    }
    const ownsLease = () => {
      if (!channel) return true
      try {
        const current = JSON.parse(localStorage.getItem(leaseKey) || '{}') as {
          id?: string
          expires?: number
        }
        const now = Date.now()
        if (current.id && current.id !== tabID && (current.expires ?? 0) > now)
          return false
        localStorage.setItem(
          leaseKey,
          JSON.stringify({ id: tabID, expires: now + 3500 })
        )
        return true
      } catch {
        return true
      }
    }
    const reconnectDelay = () => {
      const delay = 750 * 2 ** Math.min(failures++, 5)
      return Math.min(15000, delay * (0.75 + Math.random() * 0.5))
    }
    const connect = () => {
      if (!leader || disposed || source || retry !== null) return
      source = new EventSource(
        `/api/v1/events?${new URLSearchParams({ topics: 'robot,ops,system,plugins', lastEventId: String(lastEventID) })}`
      )
      eventsRef.current = source
      const connection = source
      source.onmessage = event => {
        if (source !== connection || !leader || disposed) return
        failures = 0
        try {
          const envelope = JSON.parse(event.data) as {
            id?: number
            topic?: string
            type?: string
            data?: {
              taskId?: string
              text?: string
              running?: boolean
              task?: unknown
            }
          }
          dispatchEnvelope(envelope)
          broadcast({ type: 'event', envelope })
        } catch {
          // Ignore malformed frames; reconnect remains cursor-based.
        }
      }
      source.onerror = () => {
        if (connection !== source || disposed || !leader) return
        connection.close()
        source = null
        if (!disposed && retry === null)
          retry = window.setTimeout(() => {
            retry = null
            connect()
          }, reconnectDelay())
      }
    }
    channel?.addEventListener('message', event => {
      const message = event.data as {
        type?: string
        envelope?: Parameters<typeof dispatchEnvelope>[0]
      }
      if (message.type === 'event' && message.envelope)
        dispatchEnvelope(message.envelope)
    })
    const acquireWebLock = () => {
      if (!webLocks || leader || releaseWebLock) return
      void navigator.locks
        .request('alx-events-leader', { ifAvailable: true }, lock => {
          if (!lock || disposed) return
          leader = true
          broadcast({ type: 'leader', id: tabID })
          connect()
          return new Promise<void>(resolve => {
            releaseWebLock = resolve
          })
        })
        .finally(() => {
          releaseWebLock = null
          if (leader) {
            leader = false
            source?.close()
            source = null
          }
        })
    }
    const elect = () => {
      if (webLocks) {
        acquireWebLock()
        return
      }
      const nextLeader = ownsLease()
      if (nextLeader && !leader) {
        leader = true
        connect()
      }
      if (!nextLeader && leader) {
        leader = false
        source?.close()
        source = null
      }
    }
    elect()
    heartbeat = window.setInterval(elect, 1000)
    const releaseForPageLifecycle = () => {
      if (document.visibilityState === 'hidden') releaseWebLock?.()
    }
    document.addEventListener('visibilitychange', releaseForPageLifecycle)
    window.addEventListener('pagehide', releaseForPageLifecycle)
    return () => {
      taskRefresh.dispose()
      disposed = true
      source?.close()
      eventsRef.current = null
      if (retry !== null) window.clearTimeout(retry)
      if (heartbeat !== null) window.clearInterval(heartbeat)
      releaseWebLock?.()
      if (leader && !webLocks) localStorage.removeItem(leaseKey)
      channel?.close()
      document.removeEventListener('visibilitychange', releaseForPageLifecycle)
      window.removeEventListener('pagehide', releaseForPageLifecycle)
      if (opsRefreshTimer.current !== null) {
        window.clearTimeout(opsRefreshTimer.current)
        opsRefreshTimer.current = null
      }
    }
  }, [eventsRef, opsRefreshTimer, setLoginDialog])

  // The URL selects a saved robot. A URL left behind by another account
  // cannot add a robot to the current account's list.
  useEffect(() => {
    if (guideActive) return
    const path = navigationFromURL.root
    if (!robotListReady || !path || path === root) return
    const project = projects.find(item => item.path === path)
    if (project) {
      void changeRobotList({ action: 'select', id: project.id })
      return
    }
    const parameters = new URLSearchParams(location.search)
    parameters.delete('root')
    const search = parameters.toString()
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : '',
        hash: location.hash
      },
      { replace: true }
    )
  }, [
    changeRobotList,
    guideActive,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    navigationFromURL.root,
    projects,
    robotListReady,
    root
  ])
  useEffect(() => {
    if (guideActive || report || checking || environmentChecked.current) return
    environmentChecked.current = true
    onCheck()
  }, [checking, environmentChecked, guideActive, onCheck, page, report])
  useEffect(() => {
    if (catalog.length && !catalog.some(group => group.title === catalogTitle))
      setCatalogTitle(catalog[0].title)
  }, [catalog, catalogTitle, setCatalogTitle])
  useEffect(() => {
    if (root) void validateRobot(root)
  }, [root, validateRobot])
  useEffect(() => {
    if (
      !root ||
      (section !== 'config' && !foregroundLogsOpen) ||
      hasRobotConfig
    )
      return
    let current = true
    void readRobotFile({ root, file: 'alemon.config.yaml' }, true)
      .unwrap()
      .then(result => {
        if (!current) return
        if (result.revision) configRevisions.current.set(root, result.revision)
        setRobotConfig({
          root,
          content: result.output ?? ''
        })
      })
      .catch(() => {
        if (current) setRobotConfig({ root, content: '' })
      })
    return () => {
      current = false
    }
  }, [
    configRevisions,
    foregroundLogsOpen,
    hasRobotConfig,
    readRobotFile,
    root,
    section
  ])
  useEffect(() => {
    if (developerMode) return
    if (page === 'build') setPage('robot')
    if (section === 'npmrc' || section === 'env') setSection('config')
  }, [developerMode, page, section, setPage, setSection])
}
