import { lazy } from 'react'
import { directoryName } from '../lib/directoryName'
import { FlaskConical, MessageSquare } from './icons'
import { DesktopWindow } from './DesktopWindow'
import { DeferredPanel } from './DeferredPanel'
import { qqChatWindowStorageKey } from './qqChatStorage'
import { stableHash } from './dashboardWindowUtils'

const LiveChat = lazy(() =>
  import('./LiveChat').then(module => ({ default: module.LiveChat }))
)
const TestCenter = lazy(() =>
  import('./TestCenter').then(module => ({ default: module.TestCenter }))
)

export function TestCenterWindow({
  root,
  minimized,
  zIndex,
  onClose,
  onMinimize,
  onActivate,
  native = false
}: {
  native?: boolean
  root: string
  minimized: boolean
  zIndex: number
  onClose: () => void
  onMinimize: () => void
  onActivate: () => void
}) {
  return (
    <DesktopWindow
      native={native}
      id="test"
      key={root}
      storageKey={native ? undefined : `alx:test-center:${stableHash(root)}`}
      open
      minimized={minimized}
      title="机器人测试"
      subtitle={root || '当前机器人目录'}
      icon={
        <FlaskConical className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
      }
      onClose={onClose}
      onMinimize={onMinimize}
      zIndex={zIndex}
      onActivate={onActivate}
      initialPosition={{ left: 72, top: 56 }}
      width={1180}
      height={760}
    >
      <DeferredPanel label="测试台">
        <TestCenter root={root} />
      </DeferredPanel>
    </DesktopWindow>
  )
}

export function LiveChatWindow({
  root,
  minimized,
  zIndex,
  onClose,
  onMinimize,
  onActivate,
  native = false
}: {
  native?: boolean
  root: string
  minimized: boolean
  zIndex: number
  onClose: () => void
  onMinimize: () => void
  onActivate: () => void
}) {
  return (
    <DesktopWindow
      native={native}
      id="live"
      open
      minimized={minimized}
      title="在线聊天"
      subtitle={directoryName(root)}
      icon={
        <MessageSquare className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
      }
      onClose={onClose}
      onMinimize={onMinimize}
      zIndex={zIndex}
      onActivate={onActivate}
      initialPosition={{ left: 92, top: 72 }}
      width={1180}
      height={760}
      storageKey={qqChatWindowStorageKey(root)}
    >
      <DeferredPanel label="QQ 消息">
        <LiveChat root={root} />
      </DeferredPanel>
    </DesktopWindow>
  )
}
