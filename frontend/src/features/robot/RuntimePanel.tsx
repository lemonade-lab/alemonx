import { useState } from 'react'
import { RobotJourney } from './RobotJourney'
import { TextInput } from '../../components/ui/fields'
import { RefreshButton } from '../../components/RefreshButton'
import { RobotRuntimeSwitch } from '../../components/RobotRuntimeSwitch'
import { RobotDiagnostics } from '../../components/RobotDiagnostics'
import {
  ConnectionCatalog,
  OfficialDependencyOptions
} from '../../components/OfficialResources'
import cn from 'classnames'
import {
  ClipboardList,
  Code2,
  Play,
  RefreshCw,
  Settings,
  X
} from '../../components/icons'
import { Button } from '../../components/Button'
import { RobotPanel } from '../../components/RobotPanel'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Modal } from '../../components/Modal'
import {
  ConfigFieldsEditor,
  ConfigSourceLinks
} from '../../components/PackageConfigFields'
import { type RuntimeOverview } from '../../store/workspaceApi'
import { PlatformLogo, StatusDot } from '../../components/ProjectIndicators'
import { PM2RuntimeCard } from '../../components/PM2RuntimeCard'
import { ScriptControlCard } from '../../components/ScriptControlCard'
import { useRuntimeControls } from './useRuntimeControls'
import { isMissingConfigValue } from '../workbench/workbenchHelpers'

export function RuntimePanel({
  overview,
  onConnect,
  root,
  loading,
  busy,
  developmentRunning,
  foregroundRunning,
  developmentStopping,
  foregroundStopping,
  pm2Running,
  onRefresh,
  onRefreshOverview,
  onOpenForegroundLogs,
  onOpenScriptLogs,
  onOpenPM2Logs,
  onRun,
  onSaveLogin,
  onSavePackageConfig,
  developerMode
}: {
  onConnect: () => void
  overview?: RuntimeOverview
  root: string
  loading: boolean
  busy: boolean
  developmentRunning: boolean
  foregroundRunning: boolean
  developmentStopping: boolean
  foregroundStopping: boolean
  pm2Running: boolean
  onRefresh: () => void
  onRefreshOverview: () => Promise<RuntimeOverview | undefined>
  onOpenForegroundLogs: () => void
  onOpenScriptLogs: (taskId: string) => void
  onOpenPM2Logs: () => void
  onRun: (
    action: string,
    packageName?: string,
    message?: string
  ) => Promise<boolean>
  onSaveLogin: (login: string, packageName?: string) => Promise<boolean>
  onSavePackageConfig: (
    packageName: string,
    values: Record<string, unknown>
  ) => Promise<boolean>
  developerMode: boolean
}) {
  const [livePM2, setLivePM2] = useState<boolean>()
  const runtimeControls = useRuntimeControls({
    root,
    onRefresh,
    pm2Running: livePM2 ?? pm2Running,
    foregroundRunning,
    developmentRunning,
    overview,
    onSavePackageConfig,
    onSaveLogin,
    onRefreshOverview,
    onRun
  })
  const {
    handleRefresh,
    pending,
    setPending,
    confirm,
    dependencyControl,
    dependencyControlBusy,
    setDependencyControl,
    executeDependencyControl,
    validationMessage,
    validationTitle,
    setValidationMessage,
    loginChoice,
    closeLoginDialog,
    loginDialogError,
    selectedPlatform,
    loginDialogBusy,
    choosePlatform,
    setSelectedPlatform,
    setCustomLogin,
    setCustomPackage,
    setConnectionConfig,
    setConnectionValues,
    setLoginDialogError,
    loadConnectionConfig,
    customLogin,
    scheduleLoginSave,
    customPackage,
    packageTarget,
    knownPlatform,
    installSelectedConnection,
    connectionConfig,
    connectionValues,
    updateConnectionValue,
    startFromDialog,
    framework,
    portStatus,
    portStatusBusy,
    portStatusError,
    refreshPorts,
    ask,
    pm2LocalRunning,
    askStart,
    repairRuntime
  } = runtimeControls

  return (
    <RobotPanel
      className="runtime-overview"
      icon={<Play className="size-4" />}
      title={
        <span className="block truncate" title={overview?.name}>
          {overview?.name || '正在读取项目…'}
        </span>
      }
      description={
        overview
          ? `${overview.version || '未设置版本'} · ${overview.runtime === 'bun' ? 'Bun' : 'Node.js'} · ${overview.packageManager}${framework?.version ? ` · AlemonJS ${framework.version}` : ''}`
          : undefined
      }
      actions={
        <div className="flex flex-wrap items-center gap-2 @max-[380px]/robot-panel:gap-1 @max-[380px]/robot-panel:[&_.secondary-button]:px-1!">
          <RobotDiagnostics key={`diagnostics:${root}`} root={root} />
          {overview && (
            <RobotRuntimeSwitch
              key={root}
              root={root}
              current={overview.runtime === 'bun' ? 'bun' : 'node'}
              disabled={loading || busy}
              onChanged={handleRefresh}
            />
          )}
          <Button variant="icon" size="inherit"
            className="size-9 shrink-0 p-0"
            disabled={loading}
            onClick={handleRefresh}
            aria-label="刷新运行状态"
            title="刷新运行状态"
          >
            <RefreshCw className="size-4" />
          </Button>
        </div>
      }
    >
      <ConfirmDialog
        open={Boolean(pending)}
        title={pending?.label ?? ''}
        confirmLabel={pending?.label}
        message={pending?.note ?? ''}
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
      <Modal
        open={Boolean(dependencyControl)}
        onClose={() => !dependencyControlBusy && setDependencyControl(null)}
        ariaLabel="管理依赖"
      >
        <section className="modal-surface flex min-h-0 flex-col max-h-[calc(100dvh-48px)] w-full max-w-md gap-4 overflow-hidden">
          <header className="shrink-0">
            <strong>管理依赖</strong>
            <p className="mt-1 text-xs text-slate-500">
              使用当前项目的包管理器修改 package.json 与锁文件。
            </p>
          </header>
          <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-1">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['add', '安装依赖'],
                  ['link', '链接本地包'],
                  ['remove', '移除依赖']
                ] as const
              ).map(([mode, label]) => (
                <button
                  className={cn(
                    'h-9 rounded-md border text-xs font-medium transition',
                    dependencyControl?.mode === mode
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50'
                  )}
                  key={mode}
                  onClick={() =>
                    setDependencyControl(current =>
                      current ? { ...current, mode } : current
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              包名
              <TextInput
                list={
                  dependencyControl?.mode === 'add'
                    ? 'official-dependency-options'
                    : undefined
                }
                className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={dependencyControl?.name ?? ''}
                onChange={event =>
                  setDependencyControl(current =>
                    current ? { ...current, name: event.target.value } : current
                  )
                }
                placeholder={
                  dependencyControl?.mode === 'link'
                    ? '如 @scope/package 或本地链接名'
                    : '如 @alemonjs/onebot'
                }
                autoFocus
              />
            </label>
            {dependencyControl?.mode === 'add' && (
              <OfficialDependencyOptions id="official-dependency-options" />
            )}
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              版本（可选）
              <TextInput
                className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-100"
                value={dependencyControl?.version ?? ''}
                onChange={event =>
                  setDependencyControl(current =>
                    current
                      ? { ...current, version: event.target.value }
                      : current
                  )
                }
                placeholder="如 ^2.0.0 或 latest"
                disabled={dependencyControl?.mode === 'link'}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['dependencies', 'devDependencies'] as const).map(scope => (
                <button
                  className={cn(
                    'h-9 min-w-0 whitespace-nowrap rounded-md border text-xs! font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
                    dependencyControl?.scope === scope
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50'
                  )}
                  disabled={dependencyControl?.mode !== 'add'}
                  key={scope}
                  onClick={() =>
                    setDependencyControl(current =>
                      current ? { ...current, scope } : current
                    )
                  }
                >
                  {scope}
                </button>
              ))}
            </div>
          </div>
          <footer className="flex shrink-0 justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDependencyControl(null)}
            >
              取消
            </Button>
            <Button
              loading={dependencyControlBusy}
              disabled={!dependencyControl?.name.trim()}
              onClick={() => void executeDependencyControl()}
            >
              {dependencyControl?.mode === 'link'
                ? '链接本地包'
                : dependencyControl?.mode === 'remove' ? '移除依赖' : '安装依赖'}
            </Button>
          </footer>
        </section>
      </Modal>
      <ConfirmDialog
        open={Boolean(validationMessage)}
        title={validationTitle}
        subtitle={
          validationTitle === '已有进程在运行'
            ? '同一机器人目录同时只能以一种方式运行。'
            : '请先填写连接包声明的必填字段。'
        }
        message={validationMessage}
        confirmLabel="知道了"
        cancelLabel="关闭"
        onCancel={() => setValidationMessage('')}
        onConfirm={() => setValidationMessage('')}
      />
      {loginChoice && (
        <Modal
          open
          onClose={closeLoginDialog}
          ariaLabel={loginChoice.label}
          className="bg-slate-950/25 p-6"
        >
          <section
            className="modal-surface modal-surface-flush grid h-[min(720px,calc(100dvh-48px))] max-h-[min(720px,calc(100dvh-48px))] min-h-0 w-full max-w-2xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={loginChoice.label}
          >
            <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <strong className="text-sm text-ink-950">
                  {loginChoice.label}
                </strong>
              </div>
              <Button variant="icon" size="inherit"

                onClick={closeLoginDialog}
                aria-label="关闭"
              >
                <X />
              </Button>
            </header>
            <div className="grid min-h-0 gap-4 overflow-y-auto p-5">
              {loginDialogError && (
                <p className="m-0 rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-xs leading-5 text-orange-800">
                  {loginDialogError}
                </p>
              )}
              <section className="rounded-lg border border-slate-200">
                <header className="border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <strong className="text-xs text-slate-700">
                    选择登录平台
                  </strong>
                </header>
                <div className="grid gap-3 p-3 sm:grid-cols-3">
                  <ConnectionCatalog
                    root={root}
                    value={selectedPlatform}
                    label="登录平台"
                    busy={busy || loginDialogBusy}
                    onInstall={(action, target) => onRun(action, target)}
                    onClear={() => void choosePlatform('')}
                    onCustom={() => void choosePlatform('__custom__')}
                    onPending={() => {
                      setSelectedPlatform('__pending__')
                      setCustomLogin('')
                      setCustomPackage('')
                      setConnectionConfig(null)
                      setConnectionValues({})
                    }}
                    onLogin={(login, pkg) => {
                      setSelectedPlatform(login)
                      setCustomLogin(login)
                      setCustomPackage(pkg)
                      setLoginDialogError('')
                      void onRefreshOverview()
                      void loadConnectionConfig(pkg)
                    }}
                  />
                  {selectedPlatform === '__custom__' && (
                    <>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        登录连接
                        <TextInput
                          value={customLogin}
                          onChange={event => {
                            setCustomLogin(event.target.value)
                            scheduleLoginSave({
                              login: event.target.value,
                              packageName: customPackage.trim()
                            })
                          }}
                          placeholder="如 onebot"
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        连接包（可选）
                        <TextInput
                          value={customPackage}
                          onChange={event => {
                            setCustomPackage(event.target.value)
                            setConnectionConfig(null)
                          }}
                          placeholder="如 @alemonjs/onebot"
                        />
                      </label>
                    </>
                  )}
                </div>
                {selectedPlatform === '__custom__' &&
                  packageTarget &&
                  !knownPlatform?.installed && (
                    <footer className="flex items-center justify-between border-t border-slate-200 px-3 py-2">
                      <small className="text-xs text-slate-500">
                        安装后可读取连接配置。
                      </small>
                      <Button variant="secondary" size="inherit"

                        disabled={busy || loginDialogBusy}
                        onClick={() => void installSelectedConnection()}
                      >
                        安装连接包
                      </Button>
                    </footer>
                  )}
              </section>
              {connectionConfig?.fields?.length ? (
                <section className="rounded-lg border border-slate-200">
                  <header className="border-b border-slate-200 bg-slate-50 px-3 py-2">
                    <strong className="flex items-center gap-1.5 text-xs text-slate-700">
                      <PlatformLogo
                        logo={connectionConfig.logo}
                        className="size-3.5"
                      />
                      连接配置
                    </strong>
                    <div className="flex items-center justify-between">
                      <ConfigSourceLinks
                        source={connectionConfig.configSource}
                      />
                    </div>
                  </header>
                  <div className="p-3">
                    <ConfigFieldsEditor
                      fields={connectionConfig.fields}
                      values={connectionValues}
                      onChange={updateConnectionValue}
                      className="grid gap-3 sm:grid-cols-2"
                    />
                  </div>
                </section>
              ) : packageTarget && knownPlatform?.installed ? (
                <p className="m-0 text-xs text-slate-500">
                  此连接包无需额外配置。
                </p>
              ) : null}
            </div>
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
              {(() => {
                // Whether the user actively chose a login (picked a platform
                // or typed one). The configured login is ignored here so the
                // button stays enabled when the user makes no choice.
                const userLogin = Boolean(
                  customLogin.trim() ||
                  (selectedPlatform && selectedPlatform !== '__custom__')
                )
                // Missing required fields only block start when a login is
                // chosen; without a login the robot starts directly.
                const missing = (connectionConfig?.fields ?? [])
                  .filter(
                    field =>
                      field.required &&
                      !field.default &&
                      isMissingConfigValue(connectionValues[field.name])
                  )
                  .map(field => field.description || field.name)
                const blocked =
                  selectedPlatform === '__pending__' ||
                  (userLogin && missing.length > 0)
                return (
                  <Button variant="primary" size="inherit"
                    className="gap-1.5"
                    disabled={loginDialogBusy || busy || blocked}
                    title={
                      blocked
                        ? selectedPlatform === '__pending__'
                          ? '请先安装所选连接包。'
                          : `请先填写必填项：${missing.join('、')}`
                        : userLogin
                          ? '保存配置并启动'
                          : '不登录平台，直接启动'
                    }
                    onClick={() => void startFromDialog()}
                  >
                    <Play className="size-4" />
                    {loginDialogBusy || busy
                      ? '启动中…'
                      : userLogin
                        ? '保存并启动'
                        : loginChoice.preflight.login ? '清除登录设置并启动' : '不登录平台启动'}
                  </Button>
                )
              })()}
            </footer>
          </section>
        </Modal>
      )}
      <section className="grid gap-3">
        <RobotJourney key={root} root={root} onConnect={onConnect}
          processLabel={pm2LocalRunning ? 'PM2 后台' : foregroundRunning ? '前台' : developmentRunning ? '开发模式' : ''} />
        {framework?.version && (!framework.control || !framework.sandbox) && (
          <div className="text-xs text-(--theme-text-muted)">
            AlemonJS {framework.version}
            {!framework.control && ' · 需预设应用端口'}
            {!framework.sandbox && ' · 不支持独立测试'}
          </div>
        )}
        {portStatus.length > 0 || portStatusBusy || portStatusError ? (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <div className="grid gap-1">
                <strong className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
                  端口检查
                  <StatusDot
                    active={
                      portStatus.length > 0 &&
                      portStatus.every(item => !item.occupied || item.owned)
                    }
                    label={
                      portStatus.length > 0
                        ? portStatus.some(item => item.occupied && !item.owned)
                          ? '有端口被其他进程占用'
                          : '可正常启动'
                        : '检测中'
                    }
                  />
                </strong>
              </div>
              <RefreshButton
                label="重新检测"
                onClick={() => void refreshPorts()}
                busy={portStatusBusy}
                className="ml-auto"
              />
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {portStatusError && (
                <p className="m-0 px-4 py-3 text-xs leading-5 text-orange-700">
                  {portStatusError}
                </p>
              )}
              {!portStatusError && portStatus.length === 0 && (
                <p className="m-0 px-4 py-3 text-xs leading-5 text-slate-500">
                  {portStatusBusy ? '正在检测端口…' : '暂无可检测的端口。'}
                </p>
              )}
              {!portStatusError &&
                portStatus.map(item => {
                  const blocked = item.occupied && !item.owned
                  return (
                    <div
                      key={`${item.kind}:${item.port}`}
                      className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs"
                    >
                      <i
                        className={cn(
                          'inline-block size-2 rounded-full',
                          blocked
                            ? 'bg-red-500'
                            : item.occupied
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        )}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-700">
                        {item.label}
                      </span>
                      <span className="text-slate-500">端口 {item.port}</span>
                      {item.occupied ? (
                        <span
                          className={
                            blocked ? 'text-red-600' : 'text-amber-600'
                          }
                        >
                          {blocked
                            ? `已被其他进程占用${
                                item.pid
                                  ? `（PID ${item.pid}${
                                      item.process ? `：${item.process}` : ''
                                    }）`
                                  : ''
                              }`
                            : '由本机器人进程占用'}
                        </span>
                      ) : (
                        <span className="text-emerald-600">空闲</span>
                      )}
                    </div>
                  )
                })}
            </div>
          </section>
        ) : null}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="divide-y divide-slate-200">
            <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <div className="grid min-w-0 gap-1">
                <strong className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
                  依赖
                  <StatusDot
                    active={overview?.dependenciesComplete}
                    label={overview?.dependenciesComplete ? '已安装' : '待安装'}
                  />
                </strong>
              </div>
              <div className="ml-auto flex max-w-full flex-wrap justify-end gap-2">
                <Button variant="secondary" size="inherit"
                  className="gap-1.5"
                  disabled={busy}
                  onClick={() =>
                    setDependencyControl({
                      mode: 'add',
                      name: '',
                      version: '',
                      scope: 'dependencies'
                    })
                  }
                >
                  <Settings className="size-4" />
                  管理依赖
                </Button>
                <Button variant="secondary" size="inherit"
                  className="gap-1.5"
                  disabled={busy}
                  onClick={() =>
                    ask(
                      '升级 AlemonJS',
                      '会升级 package.json 中直接声明的 alemonjs 和 @alemonjs/ 相关依赖到最新稳定版，并更新锁文件；不会升级其他业务依赖。',
                      () => onRun('upgrade-alemon')
                    )
                  }
                >
                  <RefreshCw className="size-4" />
                  升级 AlemonJS
                </Button>
              </div>
            </section>
            <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <div className="grid min-w-0 gap-1">
                <strong className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
                  前台运行
                  <StatusDot
                    active={foregroundRunning}
                    stopping={foregroundStopping}
                  />
                </strong>
                <span className="block text-xs text-slate-500">
                  {overview?.hasAppScript
                    ? foregroundStopping
                      ? '正在停止…'
                      : foregroundRunning
                        ? '运行中'
                        : developmentRunning
                          ? '请先停止开发进程'
                          : pm2LocalRunning ? '后台运行中' : '未启动'
                    : '缺少 app 命令'}
                </span>
              </div>
              <div className="ml-auto flex max-w-full flex-wrap justify-end gap-2">
                <Button variant="secondary" size="inherit"
                  className="gap-1.5"
                  disabled={busy}
                  onClick={onOpenForegroundLogs}
                  title="查看前台运行日志"
                >
                  <ClipboardList className="size-4" />
                  前台日志
                </Button>
                {overview?.hasAppScript ? (
                  <button
                    className={
                      foregroundRunning || foregroundStopping
                        ? 'secondary-button gap-1.5'
                        : 'primary-button gap-1.5'
                    }
                    disabled={busy || foregroundStopping || (!foregroundRunning && (developmentRunning || pm2LocalRunning))}
                    title={
                      developmentRunning || pm2LocalRunning
                        ? '请先停止当前正在运行的进程，避免重复登录。'
                        : ''
                    }
                    onClick={() =>
                      foregroundRunning
                        ? ask(
                            '停止前台运行',
                            '会停止当前项目的前台运行。',
                            () => onRun('app-stop')
                          )
                        : void askStart('app', '启动前台', '会直接启动机器人。')
                    }
                  >
                    {foregroundRunning || foregroundStopping ? (
                      <X className="size-4" />
                    ) : (
                      <Play className="size-4" />
                    )}
                    {foregroundStopping
                      ? '正在停止…'
                      : foregroundRunning
                        ? '停止前台'
                        : '启动前台'}
                  </button>
                ) : developerMode ? (
                  <Button variant="secondary" size="inherit"
                    className="gap-1.5"
                    disabled={busy}
                    onClick={() =>
                      ask(
                        '修复前台运行',
                        '会补齐前台运行所需的命令。',
                        () => void repairRuntime('app')
                      )
                    }
                  >
                    <Settings className="size-4" />
                    补全启动命令
                  </Button>
                ) : null}
              </div>
            </section>
          </div>
        </section>
        {developerMode && (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <div className="grid gap-1">
                <strong className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
                  开发运行
                  <StatusDot
                    active={developmentRunning}
                    stopping={developmentStopping}
                  />
                </strong>
                <span className="block text-xs text-slate-500">
                  {developmentStopping
                    ? '正在停止…'
                    : developmentRunning
                      ? '运行中'
                      : foregroundRunning
                        ? '请先停止前台进程'
                        : pm2LocalRunning
                          ? '请先停止后台进程'
                          : overview?.hasDevScript
                            ? '未启动'
                            : '缺少 dev 命令'}
                </span>
              </div>
              <div className="ml-auto flex max-w-full flex-wrap justify-end gap-2">
                {overview?.hasBuildScript && (
                  <Button variant="secondary" size="inherit"
                    className="gap-1.5"
                    disabled={busy}
                    onClick={() =>
                      ask(
                        '构建脚本',
                        '会运行 build 脚本生成构建产物；后台运行需要先构建才能识别本地应用。',
                        () => onRun('build')
                      )
                    }
                  >
                    <Code2 className="size-4" />
                    构建脚本
                  </Button>
                )}
                {overview?.hasDevScript ? (
                  <button
                    className={
                      developmentRunning || developmentStopping
                        ? 'secondary-button gap-1.5'
                        : 'primary-button gap-1.5'
                    }
                    disabled={busy || developmentStopping || (!developmentRunning && (foregroundRunning || pm2LocalRunning))}
                    title={
                      foregroundRunning || pm2LocalRunning
                        ? '请先停止当前正在运行的进程，避免重复登录。'
                        : ''
                    }
                    onClick={() =>
                      developmentRunning
                        ? ask('停止开发', '会停止当前项目的开发运行。', () =>
                            onRun('dev-stop')
                          )
                        : void askStart('dev', '启动开发', '会以开发模式启动。')
                    }
                  >
                    {developmentRunning || developmentStopping ? (
                      <X className="size-4" />
                    ) : (
                      <Play className="size-4" />
                    )}
                    {developmentStopping
                      ? '正在停止…'
                      : developmentRunning
                        ? '停止开发'
                        : '启动开发'}
                  </button>
                ) : (
                  <Button variant="secondary" size="inherit"
                    className="gap-1.5"
                    disabled={busy}
                    onClick={() =>
                      ask(
                        '修复开发命令',
                        '会补齐开发所需的运行命令，并保留现有设置。',
                        () => void repairRuntime('dev')
                      )
                    }
                  >
                    <Settings className="size-4" />
                    补全开发命令
                  </Button>
                )}
              </div>
            </header>
          </section>
        )}
        <PM2RuntimeCard
          foregroundRunning={foregroundRunning}
          onRunningChange={setLivePM2}
          root={root}
          onOpenLogs={onOpenPM2Logs}
          onProcessAction={(action, processID) =>
            onRun(action, undefined, String(processID))
          }
        />
        <ScriptControlCard root={root} onOpenLogs={onOpenScriptLogs} />
      </section>
    </RobotPanel>
  )
}
