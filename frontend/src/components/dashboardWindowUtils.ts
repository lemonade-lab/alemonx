import { openNativeWindow, bridge } from './nativeWindow'

export function stableHash(value: string) {
  let hash = 0
  for (let index = 0; index < value.length; index++) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0
  }
  return (hash >>> 0).toString(36)
}

export type RobotWindowName =
  | 'terminal'
  | 'foreground-logs'
  | 'pm2-logs'
  | 'robot-app'
  | 'pm2-processes'
  | 'test'
  | 'live'

export function openNativeRobotTool(
  name: Exclude<RobotWindowName, 'robot-app'> | 'environment' | 'tasks',
  root: string,
  taskId?: string,
  taskName?: string
) {
  const query = new URLSearchParams({ root })
  if (taskId) query.set('taskId', taskId)
  if (taskName) query.set('taskName', taskName)
  return openNativeWindow(name, query.toString())
}

export function closeNativeRobotWindow() {
  bridge?.postMessage('alx:window:close')
}

export const nativeRobotWindowProps = {
  native: true,
  open: true,
  minimized: false,
  zIndex: 100,
  onActivate: () => {},
  onMinimize: () => {},
  onClose: closeNativeRobotWindow
}
