import { NativeSelect, TextInput } from './ui/fields'
import { Button } from './Button'
import { useState, useEffect, useId } from 'react'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import { Loader2, Folder, GitBranch, Globe2, KeyRound, X } from './icons'
import { Tabs } from './Tabs'
import { Modal } from './Modal'
import {
  type GitHTTPSAuthorization,
  type GitCloneAttempt,
  gitDestinationLabel,
  formatBranchLabel,
  isCompleteGitRepositoryURL
} from './dashboardProjectUtils'

export function GitCloneDialog({
  open,
  mode,
  root,
  destination,
  busy,
  progress,
  status,
  onClose,
  onChooseDestination,
  onConfirm
}: {
  open: boolean
  mode: 'robot' | 'package'
  root: string
  destination: string
  busy: boolean
  progress: number
  status: string
  onClose: () => void
  onChooseDestination: () => void
  onConfirm: (
    repository: string,
    branch: string,
    name: string,
    mirror: string,
    depth: number,
    authorization?: GitHTTPSAuthorization
  ) => Promise<GitCloneAttempt>
}) {
  const modeTabsID = useId()
  const [repository, setRepository] = useState('')
  const [branch, setBranch] = useState(mode === 'package' ? 'release' : '')
  const [branches, setBranches] = useState<string[]>([])
  const [branchesLoading, setBranchesLoading] = useState(false)
  const [name, setName] = useState('')
  const [mirror, setMirror] = useState('official')
  const [depth, setDepth] = useState(1)
  const [connection, setConnection] = useState<'ssh' | 'https'>('https')
  const [sshKeys, setSSHKeys] = useState<Array<{ name: string }>>([])
  const [sshLoading, setSSHLoading] = useState(false)
  const [target, setTarget] = useState<{
    path: string
    exists: boolean
  } | null>(null)
  const [targetError, setTargetError] = useState('')
  const [authorizationOpen, setAuthorizationOpen] = useState(false)
  const [authorizationChecking, setAuthorizationChecking] = useState(false)
  const [authorizationError, setAuthorizationError] = useState('')
  const [authorizationUsername, setAuthorizationUsername] = useState('')
  const [authorizationToken, setAuthorizationToken] = useState('')
  useEffect(() => {
    if (open) {
      setRepository('')
      setBranch(mode === 'package' ? 'release' : '')
      setBranches([])
      setBranchesLoading(false)
      setName('')
      setMirror('official')
      setDepth(1)
      setConnection('https')
      setSSHKeys([])
      setTarget(null)
      setTargetError('')
      setAuthorizationOpen(false)
      setAuthorizationChecking(false)
      setAuthorizationError('')
      setAuthorizationUsername('')
      setAuthorizationToken('')
    }
  }, [
    open,
    mode,
    setBranch,
    setBranches,
    setBranchesLoading,
    setConnection,
    setDepth,
    setMirror,
    setName,
    setRepository,
    setSSHKeys,
    setTarget,
    setTargetError,
    setAuthorizationOpen,
    setAuthorizationChecking,
    setAuthorizationError,
    setAuthorizationToken,
    setAuthorizationUsername
  ])
  useEffect(() => {
    if (!open) return
    let active = true
    setSSHLoading(true)
    void fetch('/api/v1/system/ssh')
      .then(async response => {
        const data = (await response.json()) as {
          keys?: Array<{ name: string }>
          error?: string
        }
        if (!response.ok) throw new Error(data.error || '无法读取 SSH 状态。')
        return data.keys ?? []
      })
      .then(keys => {
        if (!active) return
        setSSHKeys(keys)
        if (keys.length) setConnection('ssh')
      })
      .catch(() => {
        if (active) setSSHKeys([])
      })
      .finally(() => {
        if (active) setSSHLoading(false)
      })
    return () => {
      active = false
    }
  }, [open, setConnection, setSSHKeys, setSSHLoading])
  useEffect(() => {
    if (!open || !destination || !repository.trim() || !name.trim()) {
      setTarget(null)
      setTargetError('')
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const checkPath =
        mode === 'package'
          ? '/api/v1/robot/packages/git-clone/check'
          : '/api/v1/robot/git-clone/check'
      const checkParameters = new URLSearchParams({ repository, name })
      checkParameters.set(
        mode === 'package' ? 'root' : 'destination',
        mode === 'package' ? root : destination
      )
      void fetch(`${checkPath}?${checkParameters}`, {
        signal: controller.signal
      })
        .then(async response => {
          const data = (await response.json()) as {
            path?: string
            exists?: boolean
            error?: string
          }
          if (!response.ok) throw new Error(data.error || '无法检查目标目录。')
          return data
        })
        .then(data => {
          setTarget({ path: data.path ?? '', exists: Boolean(data.exists) })
          setTargetError('')
        })
        .catch(reason => {
          if (!(
            reason instanceof DOMException && reason.name === 'AbortError'
          )) {
            setTarget(null)
            setTargetError(operationErrorMessage(reason, '无法检查目标目录。'))
          }
        })
    }, 260)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [
    destination,
    mode,
    name,
    open,
    repository,
    root,
    setTarget,
    setTargetError
  ])
  useEffect(() => {
    const value = repository.trim()
    if (!open || !isCompleteGitRepositoryURL(value)) {
      setBranches([])
      setBranchesLoading(false)
      return
    }
    const controller = new AbortController()
    // Show feedback immediately; the debounce only defers network traffic
    // while the URL is still being typed.
    setBranchesLoading(true)
    setBranches([])
    const timer = window.setTimeout(() => {
      void fetch(
        `/api/v1/robot/git-clone/branches?${new URLSearchParams({ repository: value })}`,
        { signal: controller.signal }
      )
        .then(async response => {
          const data = (await response.json()) as {
            branches?: string[]
            defaultBranch?: string
            error?: string
          }
          if (!response.ok) throw new Error(data.error || '无法读取远程分支。')
          return data
        })
        .then(data => {
          const availableBranches = data.branches ?? []
          setBranches(availableBranches)
          setBranch(current => {
            if (mode === 'package')
              return availableBranches.includes(current)
                ? current
                : availableBranches.includes('release')
                  ? 'release'
                  : (data.defaultBranch ?? availableBranches[0] ?? '')
            return availableBranches.includes(current)
              ? current
              : (data.defaultBranch ?? availableBranches[0] ?? '')
          })
        })
        .catch(() => {
          // 地址输入过程中或私有仓库尚未授权时保持静默，不打断用户填写。
          if (!controller.signal.aborted) setBranches([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setBranchesLoading(false)
        })
    }, 500)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [mode, open, repository, setBranch, setBranches, setBranchesLoading])
  if (!open) return null
  const usesSSH = /^(git@|ssh:\/\/)/.test(repository.trim())
  const submitClone = async (authorization?: GitHTTPSAuthorization) => {
    if (!authorization && /^https:\/\//i.test(repository.trim())) {
      setAuthorizationChecking(true)
      setAuthorizationError('')
      try {
        const response = await fetch(
          `/api/v1/robot/git-clone/auth-check?${new URLSearchParams({ repository: repository.trim() })}`
        )
        const data = (await response.json()) as {
          authorizationRequired?: boolean
          error?: string
        }
        if (!response.ok)
          throw new Error(data.error || '无法检查仓库认证状态。')
        if (data.authorizationRequired) {
          setAuthorizationOpen(true)
          setAuthorizationToken('')
          return
        }
      } catch (reason) {
        setAuthorizationError(
          operationErrorMessage(reason, '无法检查仓库认证状态。')
        )
        return
      } finally {
        setAuthorizationChecking(false)
      }
    }
    const attempt = await onConfirm(
      repository.trim(),
      branch.trim(),
      name.trim(),
      mirror,
      depth,
      authorization
    )
    if (attempt === 'authorization-required') {
      setAuthorizationOpen(true)
      setAuthorizationToken('')
    }
  }
  return (
    <Modal
      open
      ariaLabel={mode === 'package' ? '克隆插件包' : '从 Git 克隆机器人'}
    >
      <section
        className="git-dialog git-clone-dialog max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto]"
        role="dialog"
        aria-label={mode === 'package' ? '克隆插件包' : '从 Git 克隆机器人'}
      >
        <header className="gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-(--theme-accent-soft) text-(--theme-accent-text)">
            <GitBranch className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <strong className="text-sm font-semibold text-(--theme-text-strong)">
              {mode === 'package' ? '克隆插件包' : '添加 Git 仓库'}
            </strong>
            <span className="text-xs text-(--theme-text-muted)">
              {mode === 'package'
                ? '克隆到当前机器人的背包，完成后即可管理和启用。'
                : '下载完成后会自动加入机器人目录。'}
            </span>
          </div>
          <Button variant="icon" size="inherit"
            className="size-8 p-0"
            onClick={() => {
              if (authorizationOpen) {
                setAuthorizationOpen(false)
                setAuthorizationToken('')
                return
              }
              onClose()
            }}
            aria-label="关闭"
          >
            <X className="size-4" />
          </Button>
        </header>
        {authorizationOpen ? (
          <form
            className="git-clone-form grid min-h-0 content-start gap-4 overflow-auto"
            onSubmit={event => {
              event.preventDefault()
              void submitClone({
                username: authorizationUsername.trim(),
                token: authorizationToken
              })
            }}
          >
            <div className="grid gap-1">
              <strong className="text-sm font-semibold text-(--theme-text-strong)">
                HTTPS 授权
              </strong>
              <p className="text-xs leading-5 text-slate-500">
                该仓库需要身份验证。请输入代码平台账号和个人访问令牌后重试；令牌只用于本次克隆，不会写入仓库地址、配置或操作日志。
              </p>
            </div>
            <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
              账号
              <TextInput
                className="git-clone-input"
                value={authorizationUsername}
                onChange={event => setAuthorizationUsername(event.target.value)}
                autoComplete="username"
                autoFocus
                placeholder="GitHub / Gitee 账号"
              />
              {authorizationError && (
                <small className="font-normal text-red-700">
                  {authorizationError}
                </small>
              )}
            </label>
            <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
              个人访问令牌
              <TextInput
                className="git-clone-input"
                value={authorizationToken}
                onChange={event => setAuthorizationToken(event.target.value)}
                autoComplete="new-password"
                type="password"
                placeholder="PAT / Access Token"
              />
              <small className="font-normal leading-5 text-slate-500">
                GitHub 请使用有仓库读取权限的 token；Gitee
                请使用私人令牌。密码登录通常已不被支持。
              </small>
            </label>
            <footer className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <Button variant="secondary" size="inherit"
                type="button"

                onClick={() => {
                  setAuthorizationOpen(false)
                  setAuthorizationToken('')
                }}
                disabled={busy}
              >
                返回
              </Button>
              <button
                className="primary-button"
                disabled={
                  busy || !authorizationUsername.trim() || !authorizationToken
                }
              >
                {busy ? '正在授权并克隆…' : '授权并重试'}
              </button>
            </footer>
          </form>
        ) : (
          <div className="git-clone-form grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
            <Tabs
              idPrefix={modeTabsID}
              ariaLabel="仓库连接方式"
              items={[
                {
                  id: 'ssh',
                  icon: <KeyRound className="size-3.5" />,
                  label: 'SSH',
                  meta: sshKeys.length ? '推荐' : undefined
                },
                {
                  id: 'https',
                  icon: <Globe2 className="size-3.5" />,
                  label: 'HTTPS'
                }
              ]}
              onChange={setConnection}
              value={connection}
              variant="inset"
              className="w-full"
            />
            <div
              role="tabpanel"
              id={`${modeTabsID}-panel-${connection}`}
              aria-labelledby={`${modeTabsID}-tab-${connection}`}
              aria-label={connection === 'ssh' ? 'SSH' : 'HTTPS'}
              className="grid min-h-0 min-w-0 content-start gap-4 overflow-y-auto overscroll-contain"
            >
              <section className="grid gap-3" aria-label="仓库连接">
                {connection === 'ssh' && (sshLoading || !sshKeys.length) && (
                  <p
                    className="m-0 text-xs text-(--theme-text-muted)"
                    role="status"
                  >
                    {sshLoading
                      ? '正在检查 SSH…'
                      : 'SSH 未配置。可在设置中添加密钥，或切换到 HTTPS。'}
                  </p>
                )}
                <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span>仓库地址</span>
                  </span>
                  <TextInput
                    className="git-clone-input"
                    autoFocus
                    value={repository}
                    onChange={event => {
                      const value = event.target.value
                      setRepository(value)
                      setAuthorizationError('')
                      setBranch(mode === 'package' ? 'release' : '')
                      if (/^(git@|ssh:\/\/)/.test(value.trim()))
                        setConnection('ssh')
                      const derived =
                        value
                          .trim()
                          .replace(/\/$/, '')
                          .split('/')
                          .pop()
                          ?.replace(/\.git$/, '') ?? ''
                      setName(derived)
                    }}
                    placeholder={
                      connection === 'ssh'
                        ? 'git@github.com:组织/机器人仓库.git'
                        : 'https://github.com/组织/机器人仓库.git'
                    }
                  />
                  {authorizationError && (
                    <small className="font-normal text-red-700">
                      {authorizationError}
                    </small>
                  )}
                </label>
              </section>
              <fieldset className="git-clone-group min-w-0">
                <legend>克隆设置</legend>
                <div className="git-clone-fields grid gap-3">
                  {mode === 'package' ? (
                    <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                      <span className="flex items-center gap-1.5">
                        克隆分支
                        {branchesLoading && (
                          <span className="inline-flex items-center gap-1 font-normal text-slate-500">
                            <Loader2 className="size-3 animate-spin" />{' '}
                            正在读取…
                          </span>
                        )}
                      </span>
                      <NativeSelect
                        className="git-clone-input"
                        value={branch}
                        onChange={event => setBranch(event.target.value)}
                        disabled={!branches.length || branchesLoading}
                      >
                        {branchesLoading ? (
                          <option value="">正在读取发布分支…</option>
                        ) : !branches.length ? (
                          <option value="">未找到可用分支</option>
                        ) : null}
                        {branches.map(item => (
                          <option key={item} value={item}>
                            {formatBranchLabel(item)}
                          </option>
                        ))}
                      </NativeSelect>
                    </label>
                  ) : (
                    <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                      <span className="flex items-center gap-1.5">
                        分支{branchesLoading ? '' : '（可选）'}
                        {branchesLoading && (
                          <span className="inline-flex items-center gap-1 font-normal text-slate-500">
                            <Loader2 className="size-3 animate-spin" />{' '}
                            正在读取…
                          </span>
                        )}
                      </span>
                      <NativeSelect
                        className="git-clone-input"
                        value={branch}
                        onChange={event => setBranch(event.target.value)}
                        disabled={!branches.length || branchesLoading}
                      >
                        <option value="">
                          {branchesLoading ? '正在读取远程分支…' : '默认分支'}
                        </option>
                        {branches.map(item => (
                          <option key={item} value={item}>
                            {formatBranchLabel(item)}
                          </option>
                        ))}
                      </NativeSelect>
                    </label>
                  )}
                  <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                    克隆深度
                    <NativeSelect
                      className="git-clone-input"
                      value={depth}
                      onChange={event => setDepth(Number(event.target.value))}
                    >
                      <option value={1}>仅最新提交（推荐）</option>
                      <option value={50}>最近 50 条提交</option>
                      <option value={200}>最近 200 条提交</option>
                      <option value={0}>完整历史</option>
                    </NativeSelect>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                    下载来源
                    <NativeSelect
                      className="git-clone-input"
                      value={mirror}
                      onChange={event => setMirror(event.target.value)}
                    >
                      <option value="official">Git 官方（推荐）</option>
                      <option value="gh-proxy">GitHub 加速 · gh-proxy</option>
                      <option value="ghproxy-net">
                        GitHub 加速 · ghproxy.net
                      </option>
                    </NativeSelect>
                  </label>
                </div>
              </fieldset>
              <fieldset className="git-clone-group min-w-0">
                <legend>存放位置</legend>
                <div className="git-clone-fields grid gap-3">
                  <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                    所在文件夹
                    {mode === 'package' ? (
                      <span
                        className="git-clone-input truncate leading-9"
                        title={destination}
                      >
                        当前机器人背包（packages）
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="git-clone-input flex items-center gap-2 text-left"
                        onClick={onChooseDestination}
                        title={destination || undefined}
                      >
                        <Folder
                          className="size-4 shrink-0 text-(--theme-text-muted)"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {gitDestinationLabel(destination)}
                        </span>
                      </button>
                    )}
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-(--theme-text-secondary)">
                    <span className="flex min-w-0 items-center justify-between gap-2">
                      <span>新目录名称</span>
                      {target?.exists ? (
                        <small
                          className="truncate font-normal text-red-700"
                          title={`目标已存在：${target.path}`}
                        >
                          目标已存在
                        </small>
                      ) : target?.path ? null : targetError ? (
                        <small
                          className="truncate font-normal text-red-700"
                          title={targetError}
                        >
                          无法检查目标
                        </small>
                      ) : null}
                    </span>
                    <TextInput
                      className="git-clone-input"
                      aria-invalid={Boolean(target?.exists || targetError)}
                      value={name}
                      onChange={event => setName(event.target.value)}
                      placeholder="默认使用仓库名"
                    />
                  </label>
                </div>
              </fieldset>
            </div>
          </div>
        )}
        {!authorizationOpen && (
          <footer className="flex-wrap">
            {busy && (
              <div className="mr-auto grid min-w-0 flex-[1_1_10rem] gap-1 self-center">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span className="min-w-0 truncate" title={status}>
                    {status}
                  </span>
                  <span>{progress}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-[width] duration-500"
                    style={{ width: `${Math.max(8, progress)}%` }}
                  />
                </div>
              </div>
            )}
            <Button variant="secondary" size="inherit" onClick={onClose}>
              取消
            </Button>
            <Button variant="primary" size="inherit"
              className="gap-1.5"
              disabled={
                busy ||
                authorizationChecking ||
                ((connection === 'ssh' || usesSSH) &&
                  !sshLoading &&
                  !sshKeys.length) ||
                !repository.trim() ||
                (mode === 'package' && (branchesLoading || !branch)) ||
                !destination ||
                !name.trim() ||
                !target ||
                target.exists ||
                Boolean(targetError)
              }
              onClick={() => void submitClone()}
            >
              {busy
                ? '正在下载…'
                : authorizationChecking
                  ? '正在检查认证…'
                  : mode === 'package'
                    ? '克隆到背包'
                    : '克隆并添加'}
            </Button>
          </footer>
        )}
      </section>
    </Modal>
  )
}
