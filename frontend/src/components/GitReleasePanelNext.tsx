import { NativeSelect, TextInput } from './ui/fields'
import '../styles/features/release.css'
import { RefreshButton } from './RefreshButton'
import { useState, useEffect, useMemo, useRef } from 'react'
import cn from 'classnames'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Code2,
  GitBranch,
  RefreshCw
} from './icons'
import { RobotPanel } from './RobotPanel'
import { useGitStatusQuery } from '../store/workspaceApi'
import { emptyGitCommits, emptyGitBranches } from './dashboardProjectUtils'

export function GitReleasePanelNext({
  root,
  busy,
  version,
  onVersionChange
}: {
  root: string
  busy: boolean
  version: string
  onVersionChange: (value: string) => void
}) {
  type SourceCommit = {
    sha: string
    shortSha: string
    subject: string
    createdAt: string
  }
  type GitStatus = {
    packageName?: string
    packageVersion?: string
    packageManager?: string
    repository?: string
    branch?: string
    remoteBranch?: string
    remoteReachable?: boolean
    remoteAdvice?: string
    localHead?: string
    remoteHead?: string
    suggestedVersion?: string
    sourceCommits?: SourceCommit[]
    sourceBranches?: Array<{ name: string; commits: SourceCommit[] }>
    gitReady?: boolean
    checks?: string[]
    issues?: string[]
  }
  type BuildSession = {
    sessionId: string
    branch: string
    commit: string
    target: string
    files: string[]
    defaultArtifacts?: string[]
    logs: string
    expiresAt: string
  }
  type PublishResult = { output?: string; path?: string }
  const {
    data,
    isFetching: loading,
    error,
    refetch
  } = useGitStatusQuery(root, { skip: !root })
  const [sourceCommit, setSourceCommit] = useState('')
  const [sourceBranch, setSourceBranch] = useState('')
  const [phase, setPhase] = useState<
    'source' | 'building' | 'artifacts' | 'confirm' | 'published'
  >('source')
  const [session, setSession] = useState<BuildSession | null>(null)
  const [artifacts, setArtifacts] = useState<string[]>([])
  const [expandedArtifacts, setExpandedArtifacts] = useState<string[]>([])
  const [requestError, setRequestError] = useState('')
  const [result, setResult] = useState<PublishResult | null>(null)
  const [retryingTag, setRetryingTag] = useState(false)
  const [remoteRefreshError, setRemoteRefreshError] = useState('')
  const [remoteRefreshNonce, setRemoteRefreshNonce] = useState(0)
  const remoteBranchesRefreshed = useRef('')
  const status = error
    ? { issues: ['无法读取 Git 发布状态。'] }
    : (data as GitStatus | undefined)
  const branches = status?.sourceBranches ?? emptyGitBranches
  const selectedBranch =
    branches.find(item => item.name === sourceBranch) ??
    branches.find(item => item.name === status?.branch) ??
    branches[0]
  const targetReleaseBranch =
    selectedBranch?.name === status?.remoteBranch
      ? 'release'
      : `${(selectedBranch?.name || 'source').replace(/[\s/]+/g, '-')}-release`
  const createsVersionTag =
    (session?.target || targetReleaseBranch) === 'release'
  const commits =
    selectedBranch?.commits ?? status?.sourceCommits ?? emptyGitCommits
  useEffect(() => {
    if (!root || !status?.gitReady || remoteBranchesRefreshed.current === root)
      return
    remoteBranchesRefreshed.current = root
    setRemoteRefreshError('')
    void fetch('/api/v1/publish/git/refresh-branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ root })
    })
      .then(async response => {
        if (response.ok) {
          await refetch()
          return
        }
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string
        }
        setRemoteRefreshError(payload.error || '无法刷新远程分支状态。')
      })
      .catch(reason => {
        setRemoteRefreshError(
          reason instanceof Error ? reason.message : '无法刷新远程分支状态。'
        )
      })
  }, [
    refetch,
    remoteRefreshNonce,
    root,
    setRemoteRefreshError,
    status?.gitReady
  ])
  useEffect(() => {
    if (!branches.some(item => item.name === sourceBranch))
      setSourceBranch(status?.branch || branches[0]?.name || '')
    if (!commits.some(item => item.sha === sourceCommit))
      setSourceCommit(commits[0]?.sha ?? '')
  }, [
    branches,
    commits,
    sourceBranch,
    sourceCommit,
    status?.branch,
    setSourceBranch,
    setSourceCommit
  ])
  const issues = status?.issues ?? []
  const blockingIssues = issues
  const ready = !loading && blockingIssues.length === 0 && !!sourceCommit
  const refresh = () => {
    setPhase('source')
    setSession(null)
    setArtifacts([])
    setRequestError('')
    setResult(null)
    remoteBranchesRefreshed.current = ''
    setRemoteRefreshNonce(value => value + 1)
    void refetch()
  }
  const post = async <T,>(url: string, body: object): Promise<T> => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const payload = (await response.json().catch(() => ({}))) as T & {
      error?: string
    }
    if (!response.ok) throw new Error(payload.error || '请求失败，请稍后重试。')
    return payload
  }
  const prepareBuild = async () => {
    if (!selectedBranch?.name || !sourceCommit) return
    setPhase('building')
    setRequestError('')
    setResult(null)
    try {
      const next = await post<BuildSession>('/api/v1/publish/git/prepare', {
        root,
        branch: selectedBranch.name,
        commit: sourceCommit
      })
      setSession(next)
      setArtifacts(
        next.defaultArtifacts ??
          ['lib', 'dist', 'README.md'].filter(item => next.files.includes(item))
      )
      setPhase('artifacts')
    } catch (err) {
      setRequestError(
        err instanceof Error ? err.message : '构建失败，请重新构建。'
      )
      setPhase('source')
    }
  }
  const publish = async () => {
    if (!session || !artifacts.length) return
    setRequestError('')
    try {
      const next = await post<PublishResult>('/api/v1/publish/git/publish', {
        sessionId: session.sessionId,
        version: createsVersionTag
          ? version || status?.suggestedVersion || ''
          : '',
        artifacts,
        confirm: true
      })
      setResult(next)
      setPhase('published')
    } catch (err) {
      setRequestError(
        err instanceof Error ? err.message : '发布失败，请检查日志后重试。'
      )
    }
  }
  const retryTag = async () => {
    if (!session) return
    setRetryingTag(true)
    setRequestError('')
    try {
      const next = await post<PublishResult>('/api/v1/publish/git/retry-tag', {
        sessionId: session.sessionId
      })
      setResult(next)
      setPhase('published')
    } catch (err) {
      setRequestError(
        err instanceof Error ? err.message : '标签重试失败，请稍后再试。'
      )
    } finally {
      setRetryingTag(false)
    }
  }
  const artifactIndex = useMemo(() => {
    const files = session?.files ?? []
    const directories = new Set<string>()
    const children = new Map<string, string[]>()
    for (const path of files) {
      const pieces = path.split('/')
      for (let index = 1; index < pieces.length; index += 1) {
        const parent = pieces.slice(0, index).join('/')
        const child = pieces.slice(0, index + 1).join('/')
        directories.add(parent)
        const current = children.get(parent) ?? []
        if (!current.includes(child)) children.set(parent, [...current, child])
      }
    }
    const leaves = files.filter(path => !directories.has(path))
    const descendants = new Map<string, string[]>()
    for (const leaf of leaves) {
      descendants.set(leaf, [leaf])
      const pieces = leaf.split('/')
      for (let index = 1; index < pieces.length; index += 1) {
        const parent = pieces.slice(0, index).join('/')
        descendants.set(parent, [...(descendants.get(parent) ?? []), leaf])
      }
    }
    return {
      directories,
      children,
      descendants,
      top: files.filter(path => !path.includes('/'))
    }
  }, [session])
  const selectedArtifacts = useMemo(() => new Set(artifacts), [artifacts])
  const descendantFiles = (item: string) =>
    artifactIndex.descendants.get(item) ?? []
  const isDirectory = (item: string) => artifactIndex.directories.has(item)
  const artifactSelected = (item: string) => {
    const leaves = descendantFiles(item)
    return (
      leaves.length > 0 &&
      leaves.every(leaf => {
        const parts = leaf.split('/')
        return parts.some((_, index) =>
          selectedArtifacts.has(parts.slice(0, index + 1).join('/'))
        )
      })
    )
  }
  const toggleArtifact = (item: string) => {
    setArtifacts(current => {
      const selected = new Set(current.flatMap(value => descendantFiles(value)))
      const leaves = descendantFiles(item)
      const remove = leaves.every(leaf => selected.has(leaf))
      for (const leaf of leaves) {
        if (remove) selected.delete(leaf)
        else selected.add(leaf)
      }
      return [...selected]
    })
  }
  return (
    <RobotPanel
      className="git-release-panel max-w-230 content-start"
      headerClassName="release-toolbar"
      icon={<GitBranch className="size-4" />}
      title={
        status?.packageName
          ? `${status.packageName}@${status.packageVersion || '未设置版本'}`
          : 'GIT 发布'
      }
      description={`GIT 发布 · ${status?.packageManager || '管理分支、构建产物与版本标签'}`}
      actions={
        <div className="release-toolbar-actions flex flex-wrap items-end justify-end gap-2">
          {(phase === 'artifacts' || phase === 'confirm') && (
            <button
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
              onClick={() =>
                setPhase(phase === 'confirm' ? 'artifacts' : 'source')
              }
            >
              <ArrowLeft className="size-4" />
              上一步
            </button>
          )}
          <button
            className="inline-flex size-9 items-center justify-center rounded-lg bg-white p-0 text-xs font-semibold text-slate-600 enabled:hover:bg-(--theme-surface-hover) disabled:opacity-40 dark:bg-slate-900 dark:text-slate-300"
            onClick={refresh}
            disabled={loading || busy}
            aria-label="刷新发布状态"
            title="刷新发布状态"
          >
            <RefreshCw className="size-4" />
          </button>
          {phase === 'published' ? (
            <RefreshButton
              label="重新开始"
              onClick={refresh}
              disabled={busy || loading}
            />
          ) : (
            <button
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={
                busy ||
                loading ||
                phase === 'building' ||
                (phase === 'source' && !ready) ||
                (phase === 'artifacts' && !artifacts.length)
              }
              onClick={() => {
                if (phase === 'source') void prepareBuild()
                else if (phase === 'artifacts') setPhase('confirm')
                else if (phase === 'confirm') void publish()
              }}
            >
              {phase === 'source' ? (
                <Code2 className="size-4" />
              ) : phase === 'artifacts' ? (
                <ArrowRight className="size-4" />
              ) : phase === 'confirm' ? (
                <CheckCircle2 className="size-4" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {busy || phase === 'building'
                ? '构建中…'
                : phase === 'source'
                  ? '开始构建'
                  : phase === 'artifacts'
                    ? '继续确认'
                    : '确认发布'}
            </button>
          )}
        </div>
      }
    >
      {loading ? (
        <p className="m-0 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          正在读取所选目录的 Git 状态…
        </p>
      ) : (
        <>
          {phase === 'source' && (
            <section className="release-source-card grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <div className="grid gap-1">
                <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  1. 选择源码提交
                </strong>
                <p className="m-0 text-xs leading-5 text-slate-500">
                  只会构建这次已提交的代码，不会包含你还没提交的本地修改。
                </p>
              </div>
              <label className="release-field grid gap-1 text-xs font-semibold text-slate-500">
                源码分支{' '}
                <NativeSelect
                  className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                  value={selectedBranch?.name || ''}
                  disabled={phase !== 'source'}
                  onChange={event => setSourceBranch(event.target.value)}
                >
                  {branches.map(item => (
                    <option key={item.name} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="release-field grid gap-1 text-xs font-semibold text-slate-500">
                发布目标{' '}
                <TextInput
                  className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-sm font-normal text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  value={targetReleaseBranch}
                  readOnly
                />
              </label>
              <label className="release-field release-commit-field grid gap-1 text-xs font-semibold text-slate-500">
                提交{' '}
                <NativeSelect
                  value={sourceCommit}
                  onChange={event => setSourceCommit(event.target.value)}
                  disabled={!commits.length || phase !== 'source'}
                >
                  {commits.length ? (
                    commits.map(item => (
                      <option key={item.sha} value={item.sha}>
                        {item.shortSha} · {item.subject} · {item.createdAt}
                      </option>
                    ))
                  ) : (
                    <option value="">暂无可选提交</option>
                  )}
                </NativeSelect>
              </label>
            </section>
          )}
          {phase === 'confirm' && (
            <section className="release-source-card compact grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <div className="grid gap-1">
                <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {createsVersionTag ? '3. 设置发布版本' : '3. 确认分支发布'}
                </strong>
                <p className="m-0 text-xs leading-5 text-slate-500">
                  {createsVersionTag
                    ? '发布产物到 release，并创建和推送不可覆盖的 Git Tag。'
                    : `仅更新 ${session?.target || targetReleaseBranch} 的构建产物，保留源码包版本，不创建或推送 Git Tag。`}
                </p>
              </div>
              {createsVersionTag && (
                <label className="grid max-w-xs gap-1 text-xs font-semibold text-slate-500">
                  版本{' '}
                  <TextInput
                    value={version || status?.suggestedVersion || ''}
                    onChange={event => onVersionChange(event.target.value)}
                    className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    placeholder="v0.0.1"
                  />
                </label>
              )}
            </section>
          )}
          {phase === 'building' && (
            <section className="release-source-card grid gap-1 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <div>
                <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  正在构建
                </strong>
                <p className="m-0 text-xs leading-5 text-slate-500">
                  正在隔离目录中安装依赖并执行 build。完成前不能选择产物。
                </p>
              </div>
            </section>
          )}
          {session && phase === 'artifacts' && (
            <section className="release-source-card release-artifact-card grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <div className="grid gap-1">
                <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2. 选择最终产物
                </strong>
                <p className="m-0 text-xs leading-5 text-slate-500">
                  以下是构建目录中的可选文件。非空 files 按 npm
                  发布清单默认勾选， 否则默认勾选
                  lib、dist、README.md；仍可手动调整。依赖、隐藏文件和
                  package.json 不会显示。
                </p>
              </div>
              <div className="release-artifacts flex flex-wrap gap-2">
                {artifactIndex.top.map(item => (
                  <div className="release-artifact-tree" key={item}>
                    <label
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs transition',
                        artifactSelected(item)
                          ? 'border-brand-200 bg-brand-50 text-brand-600 dark:border-brand-700 dark:bg-brand-100/30 dark:text-brand-200'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      )}
                    >
                      <input
                        className="accent-brand-600"
                        type="checkbox"
                        checked={artifactSelected(item)}
                        onChange={() => toggleArtifact(item)}
                      />
                      {isDirectory(item) && (
                        <button
                          type="button"
                          className="inline-flex size-5 items-center justify-center"
                          onClick={() =>
                            setExpandedArtifacts(current =>
                              current.includes(item)
                                ? current.filter(value => value !== item)
                                : [...current, item]
                            )
                          }
                        >
                          <ChevronRight
                            className={cn(
                              'size-3.5 transition',
                              expandedArtifacts.includes(item) && 'rotate-90'
                            )}
                          />
                        </button>
                      )}
                      <span>{item}</span>
                    </label>
                    {expandedArtifacts.includes(item) &&
                      (artifactIndex.children.get(item) ?? []).map(child => (
                        <label
                          className="artifact-child ml-5 mt-1 flex items-center gap-1.5 text-xs text-slate-500"
                          key={child}
                        >
                          <input
                            className="accent-brand-600"
                            type="checkbox"
                            checked={artifactSelected(child)}
                            onChange={() => toggleArtifact(child)}
                          />
                          <span>{child.slice(item.length + 1)}</span>
                        </label>
                      ))}
                  </div>
                ))}
              </div>
              <p className="m-0 text-xs text-slate-500">
                已选择 {artifacts.length} 项，将发布到{' '}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">
                  {session.target}
                </code>
                。本次构建保留至{' '}
                {new Date(session.expiresAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
                。
              </p>
              {session.logs && (
                <details className="release-build-log">
                  <summary>查看构建日志</summary>
                  <pre>{session.logs}</pre>
                </details>
              )}
            </section>
          )}
          {phase === 'source' && (
            <p
              className={cn(
                'rounded-lg border px-3 py-2 text-xs font-semibold',
                ready
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300'
              )}
            >
              {ready ? '✓ 可以从所选提交开始构建' : '！ 发布前需要处理以下问题'}
            </p>
          )}
          {phase === 'source' && blockingIssues.length > 0 && (
            <section className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
              <ul className="m-0 grid gap-1 pl-4 text-xs leading-5 text-amber-800 dark:text-amber-300">
                {blockingIssues.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {!status?.gitReady && null}
              {status?.repository && (
                <p className="m-0 text-xs text-amber-800 dark:text-amber-300">
                  远程仓库：
                  <code className="break-all">{status.repository}</code>
                  {status.remoteAdvice ? ` · ${status.remoteAdvice}` : ''}
                </p>
              )}
            </section>
          )}
          {phase === 'source' && remoteRefreshError && (
            <p className="m-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
              远程状态刷新失败：{remoteRefreshError}
            </p>
          )}
          {phase === 'source' &&
            status?.localHead &&
            status?.remoteHead &&
            status.localHead !== status.remoteHead && (
              <details className="m-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <summary className="cursor-pointer font-semibold">
                  查看实际比较的提交 SHA
                </summary>
                <div className="mt-2 grid gap-1 font-mono text-[11px]">
                  <span>本地 HEAD：{status.localHead}</span>
                  <span>
                    远程 {status.remoteBranch || 'main'}：{status.remoteHead}
                  </span>
                </div>
              </details>
            )}
          {phase === 'confirm' && session && (
            <p className="m-0 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs leading-5 text-brand-700 dark:border-brand-200 dark:bg-brand-100/30 dark:text-brand-200">
              即将把 {artifacts.length} 项构建产物发布到{' '}
              <code>{session.target}</code>
              {createsVersionTag ? (
                <>
                  ，并创建标签{' '}
                  <code>{version || status?.suggestedVersion}</code>。
                </>
              ) : (
                '，不创建或推送 Git Tag。'
              )}
            </p>
          )}
          {requestError && (
            <p className="m-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
              ！ {requestError}
            </p>
          )}
          {session &&
            createsVersionTag &&
            requestError.includes('release 分支已推送') && (
              <button
                className="inline-flex min-h-9 w-fit items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                disabled={retryingTag}
                onClick={() => void retryTag()}
              >
                {retryingTag ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <GitBranch className="size-4" />
                )}
                {retryingTag ? '正在重试标签…' : '重试推送 Tag'}
              </button>
            )}
          {phase === 'published' && result?.output && (
            <pre className="release-result">{result.output}</pre>
          )}
        </>
      )}
    </RobotPanel>
  )
}
