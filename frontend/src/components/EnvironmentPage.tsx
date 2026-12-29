import { RefreshButton } from './RefreshButton'
import { useNavigationState } from '../hooks/useNavigationState'
import { lazy } from 'react'
import cn from 'classnames'
import {
  AlertTriangle,
  Check as CheckIcon,
  CheckCircle2,
  Loader2,
  Code2,
  Settings,
  Terminal
} from './icons'
import { DSHWhaleIcon } from './DSHWhaleIcon'
import { DeferredPanel } from './DeferredPanel'
import { SidebarWindowActions, SidebarWindowSectionNav } from './SidebarWindow'
import { type Check } from './dashboardProjectUtils'

export function EnvironmentPage({
  report,
  checking,
  lastCheck,
  onRefresh,
  onFix,
  sidebarLayout = false
}: {
  report: { checks: Check[]; container?: boolean } | null
  checking: boolean
  lastCheck?: string
  onRefresh: () => void
  onFix: (check: Check) => void
  sidebarLayout?: boolean
}) {
  const [environmentView, setEnvironmentView] = useNavigationState<
    'general' | 'nodejs' | 'bun' | 'python' | 'dsh'
  >('environment.section', [], 'general', [
    'general',
    'nodejs',
    'bun',
    'python',
    'dsh'
  ])
  // NodeJS has its own version-management page. Keeping it out of the
  // general checklist avoids showing two competing “current” versions.
  const checks = (report?.checks ?? []).filter(check => check.id !== 'node')
  const checkOrder = [
    'node',
    'git',
    'fonts',
    'browser',
    'browser-dependencies',
    'common-dependencies'
  ]
  const orderedChecks = [...checks].sort((left, right) => {
    const leftIndex = checkOrder.indexOf(left.id)
    const rightIndex = checkOrder.indexOf(right.id)
    return (
      (leftIndex === -1 ? checkOrder.length : leftIndex) -
      (rightIndex === -1 ? checkOrder.length : rightIndex)
    )
  })
  const requiredChecks = checks.filter(check => !check.optional)
  const readyCount = requiredChecks.filter(
    check => check.status === 'ready'
  ).length
  const allReady =
    requiredChecks.length > 0 && readyCount === requiredChecks.length
  const showGeneral = !sidebarLayout || environmentView === 'general'
  const showNodeJS = !sidebarLayout || environmentView === 'nodejs'
  const showBun = !sidebarLayout || environmentView === 'bun'
  const showPython = !sidebarLayout || environmentView === 'python'
  return (
    <section className="workspace-content system-feature-page mx-auto max-w-215">
      {sidebarLayout && (
        <SidebarWindowSectionNav>
          <button
            type="button"
            aria-current={environmentView === 'general' ? 'page' : undefined}
            onClick={() => setEnvironmentView('general')}
          >
            <Settings className="size-4" /> 通用
          </button>
          <button
            type="button"
            aria-current={environmentView === 'nodejs' ? 'page' : undefined}
            onClick={() => setEnvironmentView('nodejs')}
          >
            <Terminal className="size-4" /> NodeJS
          </button>
          <button
            type="button"
            aria-current={environmentView === 'bun' ? 'page' : undefined}
            onClick={() => setEnvironmentView('bun')}
          >
            <Terminal className="size-4" /> Bun
          </button>
          <button
            type="button"
            aria-current={environmentView === 'python' ? 'page' : undefined}
            onClick={() => setEnvironmentView('python')}
          >
            <Code2 className="size-4" /> Python
          </button>
          <button
            type="button"
            data-environment-nav
            aria-current={environmentView === 'dsh' ? 'page' : undefined}
            onClick={() => setEnvironmentView('dsh')}
          >
            <DSHWhaleIcon className="size-4" /> DSH
          </button>
        </SidebarWindowSectionNav>
      )}
      {!sidebarLayout && (
        <header className="system-feature-header">
          <span
            className={cn(
              'system-feature-header-icon',
              checking
                ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                : allReady
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
            )}
          >
            {checking ? (
              <Loader2 className="size-4 animate-spin" />
            ) : allReady ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <AlertTriangle className="size-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
              全局环境
            </strong>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">
              {checking
                ? '正在检查…'
                : checks.length
                  ? `${readyCount}/${checks.length} 已就绪`
                  : '等待检查'}
              {!checking && lastCheck && ` · 最近检查 ${lastCheck}`}
            </span>
          </div>
        </header>
      )}

      {showGeneral && checking && (
        <p className="m-0 py-3 text-xs leading-5 text-slate-500">
          正在读取 Git 和系统工具状态。
        </p>
      )}

      {showGeneral && !checking && checks.length > 0 && (
        <div className="grid gap-1.5 py-3">
          {report?.container && (
            <p className="m-0 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Docker 环境的运行库由镜像提供；这里仅展示检查结果。
            </p>
          )}
          {orderedChecks.map(check => {
            const ready = check.status === 'ready'
            return (
              <article
                className={cn(
                  'system-feature-card flex items-start gap-2.5',
                  ready
                    ? 'border-emerald-200/70 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                    : 'border-amber-200/70 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20'
                )}
                key={check.id}
              >
                <span
                  className={cn(
                    'mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full',
                    ready
                      ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/60 dark:text-emerald-400'
                      : 'bg-amber-100 text-amber-600 dark:bg-amber-900/60 dark:text-amber-400'
                  )}
                >
                  {ready ? (
                    <CheckIcon className="size-3" />
                  ) : (
                    <AlertTriangle className="size-3" />
                  )}
                </span>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <strong className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {check.name}
                    {check.optional && (
                      <span className="ml-1.5 rounded bg-slate-200/70 px-1 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                        可选
                      </span>
                    )}
                  </strong>
                  <span className="text-xs leading-5 text-slate-500">
                    {check.detail}
                  </span>
                  {!ready && check.suggestion && (
                    <small className="text-xs leading-5 text-amber-700 dark:text-amber-300">
                      {check.suggestion}
                    </small>
                  )}
                </div>
                {!ready && !report?.container && (
                  <button
                    className="shrink-0 self-center rounded-md px-2 py-1 text-xs font-semibold text-brand-600 transition-colors hover:bg-white dark:text-brand-200 dark:hover:bg-slate-900"
                    onClick={() => onFix(check)}
                  >
                    {check.id === 'node' && check.status === 'outdated'
                      ? '升级'
                      : check.id === 'browser' ||
                          check.id === 'browser-dependencies' ||
                          check.id === 'common-dependencies' ||
                          check.id === 'fonts'
                        ? '安装'
                        : '修复'}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      )}

      {showGeneral && !checking && !checks.length && (
        <p className="m-0 py-3 text-xs text-slate-500">尚未获取检查结果。</p>
      )}

      <DeferredPanel label="运行环境">
        {showNodeJS && <NodeNVMPanel onChanged={onRefresh} />}
        {showBun && <BunRuntimePanel onChanged={onRefresh} />}
        {showPython && <PythonRuntimePanel onChanged={onRefresh} />}
        {(!sidebarLayout || environmentView === 'dsh') && <DSHRuntimePanel />}
      </DeferredPanel>

      {sidebarLayout &&
      environmentView !== 'bun' &&
      environmentView !== 'dsh' ? (
        <SidebarWindowActions>
          <RefreshButton label="重新检查" onClick={onRefresh} busy={checking} />
        </SidebarWindowActions>
      ) : (
        !sidebarLayout && (
          <footer className="flex justify-end border-t border-slate-100 pt-3 dark:border-slate-800">
            <RefreshButton
              label="重新检查"
              onClick={onRefresh}
              busy={checking}
            />
          </footer>
        )
      )}
    </section>
  )
}
const NodeNVMPanel = lazy(() =>
  import('./NodeNVMPanel').then(module => ({ default: module.NodeNVMPanel }))
)
const BunRuntimePanel = lazy(() =>
  import('./BunRuntimePanel').then(module => ({
    default: module.BunRuntimePanel
  }))
)
const PythonRuntimePanel = lazy(() =>
  import('./PythonRuntimePanel').then(module => ({
    default: module.PythonRuntimePanel
  }))
)
const DSHRuntimePanel = lazy(() =>
  import('./DSHRuntimePanel').then(module => ({
    default: module.DSHRuntimePanel
  }))
)
