import { PluginPreflight } from './RobotMaintenance'
import { pluginState, useInspection } from '../hooks/useInspection'
import { Button } from './Button'
import { TextInput } from './ui/fields'
import { RefreshButton } from './RefreshButton'
import { useNavigationState } from '../hooks/useNavigationState'
import { OfficialResourceInfo } from './OfficialResources'
import { useAutoSave } from '../hooks/useAutoSave'
import { useEffect, useState } from 'react'
import cn from 'classnames'
import {
  Activity,
  Archive,
  ArrowLeft,
  FileText,
  GitBranch,
  Package,
  RefreshCw,
  Settings,
  Trash2
} from './icons'
import { Tabs } from './Tabs'
import { RobotPanel } from './RobotPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { ConfigFieldsEditor, ConfigSourceLinks } from './PackageConfigFields'
import { sameConfigValues } from './configFieldUtils'
import {
  useLocalPackageVersionsQuery,
  useLocalPackageReadmeQuery,
  useLocalPackageStatusQuery,
  useLocalPackageChangesQuery,
  useLocalPackageDiffQuery,
  useLocalPackageStashesQuery,
  usePackageConfigQuery
} from '../store/workspaceApi'
import { PlatformLogo } from './ProjectIndicators'
import { MarkdownPage } from './MarkdownPage'

export function BackpackPackageManager({
  root,
  item,
  busy,
  onSave,
  onRemove,
  onReplace,
  onPackageAction,
  onOpenLogs,
  onBack,
  onRefresh
}: {
  root: string
  item: {
    name: string
    version?: string
    description?: string
    path: string
    valid: boolean
  }
  busy: boolean
  onSave: (
    packageName: string,
    values: Record<string, unknown>
  ) => Promise<boolean>
  onRemove: (packageName: string) => Promise<void>
  onReplace: (
    packageName: string,
    version: string,
    force?: boolean
  ) => Promise<boolean>
  onPackageAction: (
    action: string,
    packageName: string,
    value?: string
  ) => Promise<boolean>
  onOpenLogs: () => void
  onBack: () => void
  onRefresh: () => void
}) {
  const inspection = useInspection(root)
  const [tab, setTab] = useNavigationState<
    'overview' | 'readme' | 'config' | 'version' | 'changes' | 'recovery'
  >('backpack.tab', [root, item.name], 'overview', [
    'overview',
    'readme',
    'config',
    'version',
    'changes',
    'recovery'
  ])
  const [version, setVersion] = useState('')
  const [commitPage, setCommitPage] = useState(1)
  const [gitRepository, setGitRepository] = useState('')
  const [gitBranch, setGitBranch] = useState('main')
  const [forceSwitchOpen, setForceSwitchOpen] = useState(false)
  const [selectedChange, setSelectedChange] = useState('')
  const [saveState, setSaveState] = useState<
    'saved' | 'pending' | 'saving' | 'failed'
  >('saved')
  const [saveError, setSaveError] = useState('')
  const {
    data,
    isLoading: isConfigLoading,
    error
  } = usePackageConfigQuery({ root, package: item.name }, { skip: !item.valid })
  const {
    data: readme,
    isFetching: isReadmeFetching,
    error: readmeError
  } = useLocalPackageReadmeQuery(
    { root, package: item.name },
    { skip: !item.valid || tab !== 'readme' }
  )
  const {
    data: versions,
    isFetching: versionsFetching,
    error: versionsError,
    refetch: refetchVersions
  } = useLocalPackageVersionsQuery(
    { root, package: item.name, page: commitPage },
    {
      skip: !item.valid || tab !== 'version',
      refetchOnMountOrArgChange: true
    }
  )
  // Git omits dirty=false and ahead=0. A clean switch must still use the
  // non-destructive backend action so it rechecks the worktree after fetch.
  const needsForceConfirmation = Boolean(
    !versions?.branch || !versions.current || versions.dirty || versions.ahead
  )
  const { data: status, refetch: refetchStatus } = useLocalPackageStatusQuery(
    { root, package: item.name },
    { skip: !item.valid }
  )
  const { data: changes, refetch: refetchChanges } =
    useLocalPackageChangesQuery(
      { root, package: item.name },
      { skip: !item.valid || tab !== 'changes' }
    )
  const { data: diff } = useLocalPackageDiffQuery(
    { root, package: item.name, path: selectedChange },
    { skip: !item.valid || tab !== 'changes' || !selectedChange }
  )
  const { data: stashes, refetch: refetchStashes } =
    useLocalPackageStashesQuery(
      { root, package: item.name },
      { skip: !item.valid || tab !== 'recovery' }
    )
  const [values, setValues] = useState<Record<string, unknown>>({})
  const scheduleSave = useAutoSave<Record<string, unknown>>(async next => {
    setSaveState('saving')
    const saved = await onSave(item.name, next)
    setSaveState(saved ? 'saved' : 'failed')
    setSaveError(saved ? '' : '配置未保存，请检查字段或重试。')
  })
  const updateValue = (name: string, value: unknown) => {
    const next = { ...values, [name]: value }
    setValues(next)
    setSaveState('pending')
    scheduleSave(next)
  }
  useEffect(() => {
    if (!data) return
    const next: Record<string, unknown> = {}
    for (const field of data.fields ?? []) {
      if (field.name in data.values) {
        next[field.name] = data.values[field.name]
      } else if (field.default !== undefined && field.default !== null) {
        next[field.name] = field.default
      }
    }
    setValues(current => (sameConfigValues(current, next) ? current : next))
  }, [data, setValues])
  useEffect(() => {
    if (versions?.latest && !version) setVersion(versions.latest)
  }, [versions, setVersion, version])
  useEffect(() => {
    if (!status) return
    setGitRepository(status.repository || '')
    setGitBranch(status.branch || 'main')
  }, [status, setGitBranch, setGitRepository])
  const refreshCommitHistory = async () => {
    const refreshed = await onPackageAction(
      'refresh-local-package-history',
      item.name
    )
    if (!refreshed) return
    setCommitPage(1)
    if (tab === 'version') await refetchVersions()
    void refetchStatus()
  }
  const configureGit = async () => {
    const configured = await onPackageAction(
      'configure-local-package-git',
      item.name,
      JSON.stringify({ repository: gitRepository, branch: gitBranch })
    )
    if (!configured) return
    setCommitPage(1)
    setVersion('')
    await refetchStatus()
    if (tab === 'version') await refetchVersions()
  }
  const tabs = (
    <Tabs
      ariaLabel="插件详情"
      className="overflow-x-auto overflow-y-hidden [&>button]:shrink-0 [&>button]:whitespace-nowrap [&_svg]:shrink-0"
      items={[
        {
          id: 'overview',
          label: '概览',
          icon: <Activity className="size-3.5" />
        },
        {
          id: 'readme',
          label: '文档',
          icon: <FileText className="size-3.5" />
        },
        {
          id: 'config',
          label: '配置',
          icon: <Settings className="size-3.5" />
        },
        {
          id: 'version',
          label: '版本',
          icon: <GitBranch className="size-3.5" />
        },
        {
          id: 'changes',
          label: '改动',
          icon: <FileText className="size-3.5" />
        },
        {
          id: 'recovery',
          label: '恢复',
          icon: <Archive className="size-3.5" />
        }
      ]}
      onChange={setTab}
      value={tab}
    />
  )
  return (
    <RobotPanel
      className="backpack-manager"
      scrollBody
      bodyKey={tab}
      bodyToolbar={tabs}
      icon={<Package className="size-4" />}

      title={
        <span className="block truncate" title={item.name}>
          {item.name}
          {item.version && (
            <em className="ml-2 not-italic text-xs text-slate-400">
              v{item.version}
            </em>
          )}
        </span>
      }
      actions={
        <>
          <Button variant="ghost" size="inherit"
            className="gap-1.5"
            title="返回背包"
            onClick={onBack}
          >
            <ArrowLeft className="size-4" />
            <span className="@max-[380px]/robot-panel:sr-only">返回背包</span>
          </Button>
          <Button variant="icon" size="inherit"
            className="size-9 p-0"
            disabled={busy || versionsFetching}
            onClick={() => {
              onRefresh()
              if (tab === 'version') {
                if (status?.source === 'git') void refreshCommitHistory()
                else void refetchVersions()
              }
            }}
            title="刷新背包"
          >
            <RefreshCw className="size-4" />
          </Button>
          <button
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-red-200 px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            disabled={busy}
            onClick={() => void onRemove(item.name)}
          >
            <Trash2 className="size-4" />
            {item.valid ? '卸载' : '删除目录'}
          </button>
        </>
      }
    >
      <div className="grid gap-3">
        {!item.valid ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
            package.json 无效，请修复或移除目录。
          </p>
        ) : tab === 'overview' ? (
          <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
              <span>实例状态：{pluginState(inspection, item.name)}</span>
              <span>启用状态：{status?.enabled ? '已启用' : '未启用'}</span>
              <span>
                来源：
                {status?.source === 'git'
                  ? `Git ${status.branch || ''}`
                  : '本地目录'}
              </span>
              <span>
                工作区：{status?.workspaceEnabled ? '已启用' : '未启用'}
              </span>
              <span>配置：{status?.configComplete ? '完整' : '需补充'}</span>
            </div>
            {status?.issues.length ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs leading-5 text-amber-800">
                {status.issues.map(issue => (
                  <div key={issue}>{issue}</div>
                ))}
              </div>
            ) : null}
            {status?.source === 'git' && (
              <PluginPreflight key={item.name} root={root} name={item.name} busy={busy} />
            )}
            <div className="flex gap-2 justify-end">
              {status?.rollback && (
                <Button
                  variant="secondary"
                  size="inherit"
                  className="text-xs"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      window.confirm(
                        '回退 ' + item.name + ' 到上次安全更新前的版本并重载？依赖会同步，数据库不会回退。如涉及迁移，请先另行备份数据库。'
                      ) &&
                      (await onPackageAction(
                        'rollback-backpack-plugin',
                        item.name
                      ))
                    ) {
                      onRefresh()
                      void refetchStatus()
                    }
                  }}
                >
                  回退并重载
                </Button>
              )}
              <RefreshButton
                label="刷新插件状态"
                onClick={() => void refetchStatus()}
              />
              <Button
                variant="secondary"
                size="inherit"
                className="text-xs"
                onClick={onOpenLogs}
              >
                日志
              </Button>
            </div>
          </section>
        ) : tab === 'readme' ? (
          <div className="grid gap-3">
            <OfficialResourceInfo
              name={item.name}
              repository={status?.repository}
            />
            {isReadmeFetching ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                正在读取 README.md…
              </p>
            ) : readmeError || !readme ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                暂无 README.md
              </p>
            ) : (
              <MarkdownPage markdown={readme.output} />
            )}
          </div>
        ) : tab === 'config' ? (
          isConfigLoading ? (
            <p className="backpack-manager-note">正在读取插件的配置声明…</p>
          ) : error || !data || !data.fields?.length ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <p className="m-0 text-sm text-slate-500">
                暂无可编辑配置
              </p>
              <ConfigSourceLinks source={data?.configSource} />
            </div>
          ) : (
            <section
              aria-label="插件配置"
              className="grid min-w-0 gap-5 rounded-xl border border-(--theme-border-default) bg-(--theme-surface-raised) p-3 sm:p-4"
            >
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-(--theme-border-default) pb-3">
                <div className="grid min-w-0 gap-1">
                  <strong className="flex items-center gap-2 text-sm font-semibold text-(--theme-text-primary)">
                    <PlatformLogo
                      logo={data.logo}
                      className="size-4 shrink-0"
                    />
                    插件配置
                  </strong>
                  <p className="m-0 wrap-anywhere text-xs leading-relaxed text-(--theme-text-muted)">
                    保存到当前机器人的 <code>alemon.config.yaml</code> ·{' '}
                    <code>{data.namespace}.*</code>
                  </p>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    role="status"
                    className={cn(
                      'wrap-anywhere text-xs',
                      saveState === 'failed'
                        ? 'text-(--theme-danger-text)'
                        : 'text-(--theme-text-muted)'
                    )}
                  >
                    {saveState === 'pending'
                      ? '等待保存…'
                      : saveState === 'saving'
                        ? '保存中…'
                        : saveState === 'failed'
                          ? saveError
                          : '已保存'}
                  </span>
                  <ConfigSourceLinks source={data.configSource} />
                </div>
              </header>
              <ConfigFieldsEditor
                fields={data.fields ?? []}
                values={values}
                onChange={updateValue}
              />
            </section>
          )
        ) : tab === 'changes' ? (
          <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <div className="flex items-center justify-between">
              <strong>本地改动</strong>
              <RefreshButton
                label="刷新"
                onClick={() => void refetchChanges()}
              />
            </div>
            {!changes?.items.length ? (
              <span className="text-xs text-slate-500">
                暂无 Git 改动
              </span>
            ) : (
              <div className="grid gap-2">
                {changes.items.map(change => (
                  <button
                    key={change.path}
                    type="button"
                    className={cn(
                      'rounded-md border p-2 text-left text-xs',
                      selectedChange === change.path
                        ? 'border-brand-500 bg-brand-50'
                        : 'border-slate-200'
                    )}
                    onClick={() => setSelectedChange(change.path)}
                  >
                    <code>{change.status}</code> {change.path}
                  </button>
                ))}
              </div>
            )}
            {selectedChange && diff && (
              <pre className="max-h-80 overflow-auto rounded-md bg-slate-950 p-3 text-[11px] leading-5 text-slate-100">
                {diff.diff || '没有可显示的差异。'}
              </pre>
            )}
          </section>
        ) : tab === 'recovery' ? (
          <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <strong>Git stash 恢复点</strong>
            {!stashes?.items.length ? (
              <span className="text-xs text-slate-500">
                没有可恢复的本地修改。
              </span>
            ) : (
              stashes.items.map(stash => (
                <div
                  key={stash.ref}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2 text-xs"
                >
                  <span>
                    {stash.ref} · {stash.message}
                  </span>
                  <span className="flex gap-2">
                    <Button variant="secondary" size="inherit"
                      className="text-xs"
                      onClick={() =>
                        void onPackageAction(
                          'restore-local-package-stash',
                          item.name,
                          stash.ref
                        ).then(refetchStashes)
                      }
                    >
                      恢复
                    </Button>
                    <Button variant="ghost" size="inherit"
                      className="text-xs text-red-700"
                      onClick={() =>
                        void onPackageAction(
                          'drop-local-package-stash',
                          item.name,
                          stash.ref
                        ).then(refetchStashes)
                      }
                    >
                      删除
                    </Button>
                  </span>
                </div>
              ))
            )}
          </section>
        ) : (
          tab === 'version' && (
            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <div className="grid gap-1">
                <strong className="text-slate-800">Git 版本源</strong>
                <p className="m-0 text-xs leading-5 text-slate-500">
                  {status?.source === 'git'
                    ? '保存仓库地址和分支后，可刷新该分支的 commit 列表。切换分支会更新插件文件。'
                    : '此插件目前不受 Git 管理。配置仓库后不会覆盖现有文件；请自行选择 commit 切换。'}
                </p>
              </div>
              <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
                <label className="grid gap-1 text-xs font-medium text-slate-600">
                  <span>Git 地址</span>
                  <TextInput
                    className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                    value={gitRepository}
                    onChange={event => setGitRepository(event.target.value)}
                    placeholder="https://git.example.com/owner/repository.git"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-slate-600">
                  <span>分支</span>
                  <TextInput
                    className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                    value={gitBranch}
                    onChange={event => setGitBranch(event.target.value)}
                    placeholder="main"
                  />
                </label>
                <Button variant="secondary" size="inherit"
                  className="gap-1.5"
                  disabled={busy || !gitRepository.trim() || !gitBranch.trim()}
                  onClick={() => void configureGit()}
                >
                  <GitBranch className="size-4" />
                  保存 Git 地址
                </Button>
              </div>
            </section>
          )
        )}
        {tab === 'version' && versionsFetching ? (
          <p className="backpack-manager-note">正在读取可安装版本…</p>
        ) : tab === 'version' &&
          (versionsError || !versions?.versions.length) ? (
          <p className="backpack-manager-note">
            暂时无法读取此插件的版本。当前本地版本为 {item.version || '未知'}。
          </p>
        ) : (
          tab === 'version' &&
          versions && (
            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm font-semibold text-slate-800">
                    {versions.source === 'git' ? '当前分支提交' : 'npm 版本'}
                  </strong>
                  {versions.source === 'git' && (
                    <span className="flex items-center gap-2">
                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                        正在使用
                      </span>
                      <RefreshButton
                        label="刷新"
                        disabled={busy || versionsFetching}
                        onClick={() => void refreshCommitHistory()}
                        title="解除浅克隆限制并拉取当前分支完整提交记录"
                        busy={versionsFetching}
                      />
                    </span>
                  )}
                </div>
                {versions.source === 'git' ? (
                  <>
                    <dl className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-slate-50 px-3 py-2">
                        <dt className="text-[11px] font-medium text-slate-500">
                          当前分支
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-800">
                          {versions.branch || 'detached'}
                        </dd>
                      </div>
                      <div className="rounded-lg bg-slate-50 px-3 py-2">
                        <dt className="text-[11px] font-medium text-slate-500">
                          当前 commit
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-800">
                          {versions.current || item.version || '未知'}
                        </dd>
                      </div>
                    </dl>
                    {(versions.dirty || versions.ahead) && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        {versions.dirty && (
                          <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-800">
                            有未提交修改
                          </span>
                        )}
                        {!!versions.ahead && (
                          <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-800">
                            本地领先远程 {versions.ahead} 个提交
                          </span>
                        )}
                      </div>
                    )}
                    {needsForceConfirmation && (
                      <p className="text-xs leading-5 text-amber-700 dark:text-amber-300">
                        强制切换可能丢弃未提交的修改或本地领先的提交。
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs leading-5 text-slate-500">
                    当前使用 {versions.current || item.version || '未知'}
                    。未检测到 Git，使用 npm 已发布版本。
                  </p>
                )}
              </div>
              <div className="grid gap-2 border-t border-slate-200 pt-3">
                <div className="grid max-h-56 gap-1 overflow-auto">
                  {versions.versions.map(candidate => (
                    <div
                      key={candidate}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs',
                        version === candidate
                          ? 'border-brand-500 bg-brand-50 text-brand-800'
                          : 'border-slate-200 text-slate-600'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setVersion(candidate)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        {versions.source === 'npm'
                          ? `v${candidate}`
                          : (versions.labels?.[candidate] ?? candidate)}
                        {versions.source === 'git' &&
                        candidate.startsWith(versions.current)
                          ? ' · 当前'
                          : ''}
                      </button>
                      {versions.source === 'git' &&
                        !candidate.startsWith(versions.current) && (
                          <span className="flex shrink-0 gap-2">
                            <Button variant="secondary" size="inherit"
                              className="text-xs"
                              disabled={busy}
                              onClick={() =>
                                void onReplace(item.name, candidate)
                              }
                            >
                              切换
                            </Button>
                            <Button variant="ghost" size="inherit"
                              className="text-xs text-orange-700"
                              disabled={busy}
                              onClick={() => {
                                setVersion(candidate)
                                if (needsForceConfirmation) setForceSwitchOpen(true)
                                else void onReplace(item.name, candidate)
                              }}
                            >
                              强制切换
                            </Button>
                          </span>
                        )}
                    </div>
                  ))}
                </div>
                {versions.source === 'git' && (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <Button variant="ghost" size="inherit"

                      disabled={commitPage <= 1}
                      onClick={() =>
                        setCommitPage(page => Math.max(1, page - 1))
                      }
                    >
                      较新提交
                    </Button>
                    <span>
                      第 {versions.page || commitPage} 页 · 已静默拉取远程提交
                    </span>
                    <Button variant="ghost" size="inherit"

                      disabled={!versions.hasMore}
                      onClick={() => setCommitPage(page => page + 1)}
                    >
                      更早提交
                    </Button>
                  </div>
                )}
                {versions.source === 'git' &&
                  (versions.dirty || versions.ahead) &&
                  version && (
                    <Button variant="secondary" size="inherit"
                      className="w-fit gap-1.5"
                      disabled={busy}
                      onClick={() =>
                        void onPackageAction(
                          'stash-sync-local-package-release',
                          item.name,
                          version
                        )
                      }
                      title="将本地修改和未跟踪文件保存到 Git stash 后切换"
                    >
                      <Archive className="size-4" />
                      保存改动并切换到所选 commit
                    </Button>
                  )}
                {versions.source === 'npm' && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button variant="primary" size="inherit"
                      className="gap-1.5"
                      disabled={
                        busy ||
                        !version ||
                        version === versions.current ||
                        version.replace(/^v/, '') === item.version
                      }
                      onClick={() => void onReplace(item.name, version)}
                    >
                      <GitBranch className="size-4" />
                      切换版本
                    </Button>
                  </div>
                )}
              </div>
            </section>
          )
        )}
      </div>
      <ConfirmDialog
        open={forceSwitchOpen}
        title="强制切换 commit"
        subtitle="此操作只影响当前背包插件的 Git 工作区"
        message={`将把“${item.name}”切换到所选 commit，未提交的修改和未跟踪的文件将被丢弃，本地领先的提交也会从当前分支移除。\n\n机器人主项目和其他插件不会受到影响。`}
        confirmLabel="丢弃修改并切换"
        destructive
        busy={busy}
        onCancel={() => setForceSwitchOpen(false)}
        onConfirm={() => {
          void onReplace(item.name, version, true).then(success => {
            if (success) setForceSwitchOpen(false)
          })
        }}
      />
    </RobotPanel>
  )
}
