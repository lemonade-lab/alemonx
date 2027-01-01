import { ExperimentalBadge } from './ExperimentalBadge'
import { useId } from 'react'
import cn from 'classnames'
import { FlaskConical, GitBranch, Monitor } from './icons'
import { ProjectNavigation } from './ProjectNavigation'
import { useGitWorkspaceQuery } from '../store/workspaceApi'
import {
  type CatalogGroup,
  type Page,
  type Section,
  type Project,
  directoryActions
} from './dashboardProjectUtils'

export function ControlCard({
  dropdown,
  page,
  section,
  project,
  buildMode,
  catalog,
  catalogTitle,
  catalogLoading,
  developerMode,
  appLaunching,
  testLaunching,
  onOpenApp,
  appPages,
  onOpenAppPage,
  onOpenTest,
  onPage,
  onSection,
  onBuildMode,
  onOpenManifest,
  onCatalog,
  onGit
}: {
  dropdown: boolean
  page: Page
  section: Section
  project?: Project
  buildMode: 'manifest' | 'npm' | 'git'
  catalog: CatalogGroup[]
  catalogTitle: string
  catalogLoading: boolean
  developerMode: boolean
  appLaunching: boolean
  appPages: Array<{ id: string; name: string }>
  onOpenAppPage: (id: string) => void
  testLaunching: boolean
  onOpenApp: () => void
  onOpenTest: () => void
  onPage: (page: Page) => void
  onSection: (section: Section) => void
  onBuildMode: (mode: 'npm' | 'git') => void
  onOpenManifest: () => void
  onCatalog: (title: string) => void
  onGit: () => void
}) {
  const quickActionId = useId()
  const gitRoot = project?.path ?? ''
  const gitOverviewBranchesArgs = { root: gitRoot, view: 'branch' as const }
  const gitOverviewChangesArgs = { root: gitRoot, view: 'commit' as const }
  const { data: gitBranches } = useGitWorkspaceQuery(gitOverviewBranchesArgs, {
    skip: dropdown || !gitRoot || page !== 'robot' || section !== 'runtime'
  })
  const { data: gitChanges } = useGitWorkspaceQuery(gitOverviewChangesArgs, {
    skip: dropdown || !gitRoot || page !== 'robot' || section !== 'runtime'
  })
  const gitOverview =
    gitBranches && gitChanges
      ? { ...gitBranches, changes: gitChanges.changes }
      : (gitBranches ?? gitChanges ?? undefined)
  const activePrimary =
    page === 'robot'
      ? section === 'backpack'
        ? 'backpack'
        : section === 'runtime'
          ? 'runtime'
          : 'config'
      : page
  function subitemsFor(primary: Section | Page | null) {
    return primary === 'config'
      ? developerMode
        ? [
            { id: 'config', label: '机器人' },
            { id: 'npmrc', label: 'npm 源' },
            { id: 'env', label: '环境变量' }
          ]
        : []
      : primary === 'build'
        ? [
            { id: 'manifest', label: '包配置' },
            { id: 'git', label: 'GIT 发布' },
            { id: 'npm', label: 'NPM 发布' }
          ]
        : primary === 'plugins' ||
            primary === 'connections' ||
            primary === 'modules'
          ? catalog.map(item => ({ id: item.title, label: item.title }))
          : []
  }
  const activeSecondary =
    activePrimary === 'config'
      ? section
      : activePrimary === 'build'
        ? buildMode
        : catalogTitle
  function selectPrimary(item: (typeof directoryActions)[number]) {
    if (item.id === 'config') {
      onPage('robot')
      onSection('config')
    } else if (item.id === 'build') {
      onPage('build')
      onBuildMode('git')
    } else if (item.kind === 'section') {
      onPage('robot')
      onSection(item.id as Section)
    } else {
      onPage(item.id as Page)
    }
  }
  function selectSecondary(primary: string, id: string) {
    if (primary === 'config') {
      onPage('robot')
      onSection(id as Section)
    } else if (primary === 'build') {
      if (id === 'manifest') onOpenManifest()
      else {
        onPage('build')
        onBuildMode(id === 'npm' ? 'npm' : 'git')
      }
    } else {
      onPage(primary as Page)
      onCatalog(id)
    }
  }
  const navigation = (
    <ProjectNavigation
      dropdown={dropdown}
      activeID={activePrimary}
      items={[
        ...directoryActions
          .filter(item => developerMode || item.id !== 'build')
          .map(item => ({
            id: item.id,
            label: item.label,
            icon: item.icon,
            experimental: item.experimental,
            onSelect: () => selectPrimary(item),
            loading:
              activePrimary === item.id &&
              catalogLoading &&
              ['plugins', 'connections', 'modules'].includes(item.id),
            children: subitemsFor(item.id).map(child => ({
              ...child,
              active: activePrimary === item.id && activeSecondary === child.id,
              onSelect: () => selectSecondary(item.id, child.id)
            }))
          })),
        ...appPages.map(entry => ({
          id: 'webview-' + entry.id,
          label: entry.name,
          icon: <Monitor className="size-4 shrink-0" aria-hidden="true" />,
          onSelect: () => onOpenAppPage(entry.id)
        }))
      ]}
    />
  )
  const spinner = (
    <span
      className={cn(
        'inline-block shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600',
        dropdown ? 'size-4' : 'size-3.5'
      )}
      aria-hidden="true"
    />
  )
  const quickActions = [
    {
      id: 'app',
      label: '应用',
      accessibleLabel: appLaunching ? '正在启动应用…' : '打开应用',
      title: appLaunching
        ? '正在启动应用，请稍候…'
        : '打开应用（按需开启应用服务）',
      icon: appLaunching ? spinner : <Monitor className="size-3.5" />,
      disabled: appLaunching,
      onClick: onOpenApp
    },
    {
      id: 'test',
      label: '测试',
      experimental: true,
      accessibleLabel: testLaunching ? '正在启动测试…' : '打开测试',
      title: testLaunching
        ? '正在启动测试，请稍候…'
        : '打开独立测试台（不会停止机器人）',
      icon: testLaunching ? spinner : <FlaskConical className="size-3.5" />,
      disabled: testLaunching,
      onClick: onOpenTest
    }
  ]
  const quickActionButtons = quickActions.map(action => {
    const badgeId = action.experimental
      ? `${quickActionId}-experimental-${action.id}`
      : undefined
    return (
      <button
        key={action.id}
        type="button"
        className={cn(
          dropdown
            ? 'workbench-action-item'
            : 'inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-1 text-[11px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200',
          badgeId && 'relative'
        )}
        onClick={action.onClick}
        disabled={action.disabled}
        aria-label={action.accessibleLabel}
        aria-describedby={badgeId}
        title={action.title}
      >
        {action.icon}
        <span data-quick-action-label>{action.label}</span>
        {badgeId && (
          <ExperimentalBadge
            id={badgeId}
            className={
              dropdown ? 'ml-auto' : 'absolute top-0 left-1/2 -translate-x-1/2'
            }
          />
        )}
      </button>
    )
  })
  if (dropdown) {
    return (
      <>
        {navigation}
        <div className="workbench-action-divider" aria-hidden="true" />
        <button
          type="button"
          className="workbench-action-item"
          onClick={onGit}
          aria-label={`管理 ${project?.name ?? '当前机器人'} 的 Git`}
        >
          <GitBranch className="size-3.5" aria-hidden="true" />
          Git 管理
        </button>
        {quickActionButtons}
      </>
    )
  }
  return (
    <aside className="control-dock flex min-h-0 flex-col" aria-label="目录操作">
      <section className="control-card control-navigation">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="grid min-w-0 gap-1">
            <h2 className="m-0 truncate text-sm font-semibold text-(--theme-text-strong)">
              {project?.name ?? '未选择目录'}
            </h2>
            {project && (
              <small
                className="truncate text-xs text-(--theme-text-muted)"
                title={project.path}
              >
                {project.path}
              </small>
            )}
            {project && gitOverview?.repository && (
              <div
                className="flex items-center gap-1.5 text-xs text-(--theme-text-muted)"
                title={
                  gitOverview.upstream
                    ? `领先 ${gitOverview.ahead} · 落后 ${gitOverview.behind}`
                    : undefined
                }
              >
                <GitBranch className="size-3 shrink-0" aria-hidden="true" />
                <small className="truncate text-xs">
                  {gitOverview.branch || '未知分支'}
                </small>
                {gitOverview.changes.length > 0 && (
                  <small className="ml-auto shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400">
                    {gitOverview.changes.length} 项
                  </small>
                )}
              </div>
            )}
          </div>
          <button
            className="inline-flex size-7 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-300"
            onClick={onGit}
            aria-label={`管理 ${project?.name ?? '当前机器人'} 的 Git`}
            title="Git 管理"
          >
            <GitBranch className="size-3.5" />
          </button>
        </header>
        {navigation}
        {project && (
          <footer
            className="control-quick-actions grid-cols-2"
            title={project.path}
          >
            {quickActionButtons}
          </footer>
        )}
      </section>
    </aside>
  )
}
