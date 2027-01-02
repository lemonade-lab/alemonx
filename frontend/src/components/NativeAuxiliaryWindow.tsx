import '../styles/workbench.css'
import { createTaskRefresh, invalidate } from '../store/queryClient'
import { useWorkbench } from '../store/guideStore'
import { DeferredPanel } from './DeferredPanel'
import { lazy, useEffect } from 'react'
import type { RootState } from '../store/guideStore'
import { setDataTab } from '../store/dataStore'
import { AppSettingsPanel } from './AppSettingsPanel'
import { SidebarWindow } from './SidebarWindow'
import { dataNavigation } from './data/dataNavigation'
import { markNativeRuntimeReady, type AuxiliaryWindowName } from './nativeWindow'

const NativeRobotWindow = lazy(() =>
  import('./Dashboard').then(module => ({ default: module.NativeRobotWindow }))
)

const DataWorkspace = lazy(() => import('./data/DataWorkspace'))

const windowNames: Record<AuxiliaryWindowName, string> = {
  'settings': '设置',
  'data': '数据管理',
  'terminal': '终端',
  'foreground-logs': '前台日志',
  'pm2-logs': 'PM2 日志',
  'robot-app': '机器人应用',
  'pm2-processes': 'PM2 进程',
  'test': '机器人测试',
  'tasks': '任务记录',
  'environment': '全局环境',
  'browser': '浏览器',
  'plugins': '系统插件',
  'plugin': '插件页面'
}
export function NativeAuxiliaryWindow({ name }: { name: AuxiliaryWindowName }) {
  const dataTab = useWorkbench((state: RootState) => state.dataPreferences.tab)
  const title = windowNames[name]

  useEffect(() => {
    const root = new URLSearchParams(location.search).get('root')
    const project = root?.split(/[\\/]/).filter(Boolean).at(-1)
    document.title = [title, project, 'AlemonX'].filter(Boolean).join(' · ')
  }, [name, title])

  useEffect(() => {
    const taskRefresh = createTaskRefresh()
    const channel = new BroadcastChannel('alx-events')
    channel.onmessage = ({ data }) => {
      if (data?.type !== 'event') return
      const { topic, type } = data.envelope ?? {}
      if (topic === 'robot' && type === 'task') taskRefresh.schedule()
      if (
        type === 'system.cursor-expired' ||
        type === 'system.store-recovered'
      ) {
        invalidate(['OperationTasks', 'SetupPlugins', 'SetupUpdate'])
      }
      if (topic === 'plugins') invalidate(['SetupPlugins'])
      if (topic === 'ops' || type === 'system.store-recovered')
        window.dispatchEvent(new Event('alx:ops-changed'))
      if (type === 'system.update.changed') invalidate(['SetupUpdate'])
      window.dispatchEvent(
        new CustomEvent('alx:unified-event', { detail: data.envelope })
      )
    }
    markNativeRuntimeReady()
    return () => {
      taskRefresh.dispose()
      channel.close()
    }
  }, [])

  if (name !== 'settings' && name !== 'data')
    return (
      <DeferredPanel label={title}>
        <NativeRobotWindow name={name} />
      </DeferredPanel>
    )

  const props = {
    native: true,
    open: true,
    minimized: false,
    title,
    icon: null,
    zIndex: 100,
    onClose: () => {},
    onMinimize: () => {},
    onActivate: () => {}
  }

  return (
    <>
      {name === 'settings' ? (
        <AppSettingsPanel id="app-settings" {...props} />
      ) : (
        <SidebarWindow
          id="system:data"
          {...props}
          sidebarAriaLabel="数据导航"
          items={dataNavigation}
          activeItem={dataTab}
          onActiveItemChange={item => setDataTab(item)}
        >
          <DeferredPanel label={title} preview>
            <DataWorkspace />
          </DeferredPanel>
        </SidebarWindow>
      )}
    </>
  )
}
