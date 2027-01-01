import { installRetry } from './features/guide/guideHelpers'
import {
  EnvironmentFixDialog,
  FlowView as LazyFlowView
} from './features/workbench/DeferredTools'
import { guideStepPath } from './lib/routePaths'
import './styles/workbench.css'
import type { RobotList } from './lib/workspaceRobots'
import { openNativeWindow } from './components/nativeWindow'
import { lazy, useEffect, useRef, useState } from 'react'
import {
  useLocation,
  useNavigate,
  useRouteParams
} from './hooks/useWorkbenchRoute'
import { Dashboard } from './components/Dashboard'
import { DeferredPanel } from './components/DeferredPanel'
import type { SettingsSection } from './components/settingsSections'
import { navigationKey, setNavigationValue } from './store/navigationStore'
import {
  useGoalsQuery,
  useLazyEnvironmentReportQuery
} from './store/workspaceApi'
import { GuideHome } from './features/guide/GuideHome'
import { Settings } from './components/icons'
import type {
  Check,
  Creation,
  Goal,
  ProjectConfig,
  Report
} from './features/guide/types'

const AppSettingsPanel = lazy(() =>
  import('./components/AppSettingsPanel').then(module => ({
    default: module.AppSettingsPanel
  }))
)

export default function App({
  initialRobots,
  initialGuide: FlowView = LazyFlowView
}: {
  initialGuide?: typeof LazyFlowView
  initialRobots?: Promise<RobotList>
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [creation, setCreation] = useState<Creation | null>(null)
  const [repairCheck, setRepairCheck] = useState<Check | null>(null)
  const [
    loadEnvironmentReport,
    {
      currentData: environmentData,
      isFetching: checking,
      isError: environmentCheckFailed,
      originalArgs: checkedEnvironment
    }
  ] = useLazyEnvironmentReportQuery()
  const settingsTitle = '设置'
  const params = useRouteParams()
  const routeGoal = params?.goal
  const guideGroup = params?.group
  const selectedID = routeGoal ?? null
  const guideOpen = !location.pathname.startsWith('/dashboard')
  const previousGuide = useRef(guideOpen)
  useEffect(() => {
    document.title = guideOpen ? '新手引导 · AlemonX' : '工作台 · AlemonX'
    if (previousGuide.current === guideOpen) return
    previousGuide.current = guideOpen
    // Keep focus in dialogs and editors that already claimed it.
    const active = document.activeElement
    if (
      active === document.body ||
      active?.closest('.workbench-content-header')
    ) {
      document
        .getElementById('workbench-content')
        ?.focus({ preventScroll: true })
    }
  }, [guideOpen])
  const { data: goalData, isLoading: loading } = useGoalsQuery(undefined, {
    skip: !guideOpen
  })
  const goals = (goalData as Goal[] | null | undefined) ?? []
  const guideHasBack = Boolean(
    guideGroup || (routeGoal && params?.step !== '0')
  )
  const guideBack = useRef<() => void>(() => {})
  const dashboardReturn = useRef('/dashboard/robot')
  const activeID = selectedID ?? 'install'
  const report =
    checkedEnvironment?.goalId === activeID
      ? ((environmentData as Report | undefined) ?? null)
      : null
  const activeGoal = goals.find(goal => goal.id === activeID)
  const [settingsMounted, setSettingsMounted] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsMinimized, setSettingsMinimized] = useState(false)
  const [settingsLayer, setSettingsLayer] = useState(108)
  const nextWindowLayer = useRef(108)

  function openSettings(section?: SettingsSection) {
    if (openNativeWindow('settings', section)) return
    if (section) {
      setNavigationValue({
        key: navigationKey('settings.section', []),
        value: section
      })
    }
    const layer = ++nextWindowLayer.current
    setSettingsLayer(layer)
    setSettingsMounted(true)
    setSettingsOpen(true)
    setSettingsMinimized(false)
    window.dispatchEvent(
      new CustomEvent('alx:desktop-window-layer', { detail: layer })
    )
  }

  useEffect(() => {
    if (location.pathname === '/') navigate('/guide', { replace: true })
  }, [location.pathname, navigate])
  useEffect(() => {
    const syncWindowLayer = (event: Event) => {
      const layer = (event as CustomEvent<number>).detail
      if (typeof layer === 'number')
        nextWindowLayer.current = Math.max(nextWindowLayer.current, layer)
    }
    window.addEventListener('alx:desktop-window-layer', syncWindowLayer)
    return () =>
      window.removeEventListener('alx:desktop-window-layer', syncWindowLayer)
  }, [])
  function openGuide(path = '/guide') {
    if (!guideOpen) {
      dashboardReturn.current =
        location.pathname + location.search + location.hash
    }
    navigate(path)
    setCreation(null)
    setError('')
  }
  function selectGuideGoal(id: string | null) {
    if (id === 'manage') {
      navigate('/dashboard/robot')
      return
    }
    openGuide(id ? guideStepPath(id, 1) : '/guide')
  }
  async function checkEnvironment(variant?: string) {
    const selectedVariant = typeof variant === 'string' ? variant : ''
    try {
      setError('')
      await loadEnvironmentReport(
        { goalId: activeID, variant: selectedVariant },
        false
      ).unwrap()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : '环境检查未完成，请稍后重试。'
      )
    }
  }
  async function createProject(config: ProjectConfig) {
    if (creating) return
    const configKey = JSON.stringify(config)
    const resume = (creation?.configKey === configKey && creation.resume) || installRetry(configKey)
    const started = Date.now()
    const progress = (stage: string, detail: string) =>
      setCreation({ status: 'running', stage, detail, started })
    try {
      setCreating(true)
      setError('')
      progress('准备项目', '正在连接工作台')
      const response = await fetch('/api/v1/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson',
          ...(resume ? { 'X-ALX-Resume': resume } : {})
        },
        body: configKey
      })
      if (!response.body) throw new Error()
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let pending = ''
      let finished = false
      for (;;) {
        const { value, done } = await reader.read()
        pending += value ?? ''
        const lines = pending.split('\n')
        pending = done ? '' : lines.pop() ?? ''
        for (const line of lines) {
          if (!line.trim()) continue
          const item = JSON.parse(line) as Creation & {
            error?: string
            result?: Creation
            progress?: { stage: string; detail: string }
          }
          if (item.progress) {
            progress(item.progress.stage, item.progress.detail)
            continue
          }
          finished = true
          const result = item.result ?? item
          const next = result.resume ?? (response.status === 409 && !item.error?.includes('记录不可用') ? resume : undefined)
          installRetry(configKey, next ?? '')
          setCreation({ ...result, configKey, resume: next })
          if (item.error || !response.ok) {
            const reason = item.error || '项目创建未完成。'
            setError(reason.length > 180 && result.logs?.length
              ? (result.failedStage || '项目创建') + '失败，请展开安装日志查看原因。'
              : reason)
          }
        }
        if (done) break
      }
      if (!finished) throw new Error()
    } catch {
      setCreation(null)
      setError('安装连接中断，请先在工作台检查项目是否已创建。')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="app-shell">
      <div className="workbench-stage">
        <Dashboard
          initialRobots={initialRobots}
          report={report}
          checking={checking}
          error={error}
          onClearError={() => setError('')}
          defaultPage={params?.page === 'robot' ? 'robot' : 'environment'}
          guide={
            guideOpen
              ? {
                  onClose: () => navigate(dashboardReturn.current),
                  renderContent: (
                    stepsTarget,
                    progressTarget,
                    onStepSelect
                  ) => {
                    const onBack = guideHasBack
                      ? () => {
                          onStepSelect()
                          if (guideGroup) navigate('/guide')
                          else guideBack.current()
                        }
                      : undefined
                    return (
                      <GuideHome
                        group={guideGroup}
                        stepsTarget={stepsTarget}
                        progressTarget={progressTarget}
                        onBack={onBack}
                        onStepSelect={onStepSelect}
                        error={error}
                        onClearError={() => setError('')}
                        onSelect={selectGuideGoal}
                      >
                        <FlowView
                          loading={loading}
                          stepsTarget={stepsTarget}
                          progressTarget={progressTarget}
                          onBack={onBack}
                          onStepSelect={onStepSelect}
                          goal={selectedID ? activeGoal : undefined}
                          report={report}
                          reportVariant={
                            checkedEnvironment?.goalId === activeID
                              ? checkedEnvironment.variant
                              : undefined
                          }
                          checkFailed={
                            environmentCheckFailed &&
                            checkedEnvironment?.goalId === activeID
                          }
                          checking={checking}
                          creating={creating}
                          creation={creation}
                          onSelect={selectGuideGoal}
                          onCheck={checkEnvironment}
                          onCreate={createProject}
                          onFix={setRepairCheck}
                          registerBack={handler => {
                            guideBack.current = handler
                          }}
                        />
                      </GuideHome>
                    )
                  }
                }
              : undefined
          }
          onSelect={selectGuideGoal}
          onCreateRobot={() => openGuide('/guide/install/step/1')}
          onOpenGuide={() => openGuide()}
          onOpenSettings={openSettings}
          onMinimizeSettings={() => {
            if (settingsOpen) setSettingsMinimized(true)
          }}
          onCheck={checkEnvironment}
          onFix={setRepairCheck}
        />
      </div>
      {settingsMounted && (
        <DeferredPanel label="设置">
          <AppSettingsPanel
            id="app-settings"
            open={settingsOpen}
            minimized={settingsMinimized}
            title={settingsTitle}
            icon={
              <Settings className="size-4 text-brand-600 dark:text-brand-200" />
            }
            onClose={() => {
              setSettingsOpen(false)
              setSettingsMinimized(false)
            }}
            onMinimize={() => setSettingsMinimized(true)}
            zIndex={settingsLayer}
            onActivate={() => openSettings()}
            initialPosition={{ left: 180, top: 120 }}
            width={820}
            height={640}
          />
        </DeferredPanel>
      )}
      {repairCheck && (
        <EnvironmentFixDialog
          check={repairCheck}
          platform={report?.platform}
          onInstalled={() =>
            void checkEnvironment(
              checkedEnvironment?.goalId === activeID
                ? checkedEnvironment.variant
                : undefined
            )
          }
          onClose={() => setRepairCheck(null)}
        />
      )}
    </div>
  )
}
