import { useNavigationState } from '../../hooks/useNavigationState'
import { useAutoSave } from '../../hooks/useAutoSave'
import { useCallback, useEffect, useRef, useState } from 'react'
import { operationErrorMessage } from '../../lib/operationErrorMessage'
import { sameConfigValues } from '../../components/configFieldUtils'
import {
  useLazyPackageConfigQuery,
  useLazyRobotRuntimePreflightQuery,
  useLazyRobotRuntimeRepairQuery,
  useApplyRuntimeRepairMutation,
  useLazyRobotPortsQuery,
  type RuntimeOverview,
  type RuntimePreflight,
  type RobotPortStatus,
  type PackageConfigField
} from '../../store/workspaceApi'
import { isMissingConfigValue } from '../workbench/workbenchHelpers'

export function useRuntimeControls({
  root,
  onRefresh,
  pm2Running,
  overview,
  onSavePackageConfig,
  onSaveLogin,
  onRefreshOverview,
  liveLoginRequest,
  onRun
}: Pick<
  {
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
    liveLoginRequest: number
    developerMode: boolean
  },
  | 'root'
  | 'onRefresh'
  | 'pm2Running'
  | 'overview'
  | 'onSavePackageConfig'
  | 'onSaveLogin'
  | 'onRefreshOverview'
  | 'liveLoginRequest'
  | 'onRun'
>) {
  type PendingAction = { label: string; note: string; execute: () => void }
  type LoginChoice = {
    action: string
    label: string
    note: string
    preflight: RuntimePreflight
    requireLogin?: boolean
  }
  const [customLogin, setCustomLogin] = useState('')
  const [customPackage, setCustomPackage] = useState('')
  const [selectedPlatform, setSelectedPlatform] = useNavigationState<string>(
    'robot.platform',
    [root],
    ''
  )
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [validationMessage, setValidationMessage] = useState('')
  const [validationTitle, setValidationTitle] =
    useState('运行前配置不完整')
  const [loadPackageConfig] = useLazyPackageConfigQuery()
  const [loadRuntimePreflight] = useLazyRobotRuntimePreflightQuery()
  const [loadRuntimeRepair] = useLazyRobotRuntimeRepairQuery()
  const [loadRobotPorts] = useLazyRobotPortsQuery()
  const [applyRuntimeRepair] = useApplyRuntimeRepairMutation()
  const [portStatus, setPortStatus] = useState<RobotPortStatus[]>([])
  const [portStatusError, setPortStatusError] = useState('')
  const [portStatusBusy, setPortStatusBusy] = useState(false)
  const refreshPorts = useCallback(async () => {
    if (!root) return
    setPortStatusBusy(true)
    try {
      const result = await loadRobotPorts(root, false).unwrap()
      setPortStatus(result.items ?? [])
      setPortStatusError('')
    } catch (reason) {
      setPortStatusError(
        operationErrorMessage(reason, '端口检测失败，请稍后重试。')
      )
    } finally {
      setPortStatusBusy(false)
    }
  }, [loadRobotPorts, root])
  useEffect(() => {
    void refreshPorts()
  }, [refreshPorts])
  const handleRefresh = () => {
    onRefresh()
    void refreshPorts()
  }
  const [loginChoice, setLoginChoice] = useState<LoginChoice | null>(null)
  const [dependencyControl, setDependencyControl] = useState<{
    mode: 'add' | 'link' | 'remove'
    name: string
    version: string
    scope: 'dependencies' | 'devDependencies'
  } | null>(null)
  const [dependencyControlBusy, setDependencyControlBusy] = useState(false)
  const [connectionConfig, setConnectionConfig] = useState<{
    package: string
    fields: PackageConfigField[]
    values: Record<string, unknown>
    logo?: string
    configSource?: { readme?: string; official?: string; platform?: string }
  } | null>(null)
  const [connectionValues, setConnectionValues] = useState<
    Record<string, unknown>
  >({})
  const [loginDialogError, setLoginDialogError] = useState('')
  const [loginDialogBusy, setLoginDialogBusy] = useState(false)
  const askStartRef = useRef<
    (
      action: string,
      label: string,
      note: string,
      requireLogin?: boolean
    ) => Promise<void>
  >(() => Promise.resolve())
  const pm2LocalRunning = pm2Running
  // A missing dependency blocks every run action until dependencies install.
  const knownPlatform = (overview?.platforms ?? []).find(
    item => item.id === selectedPlatform
  )
  const packageTarget = knownPlatform?.package || customPackage.trim()
  const connectionPackage = connectionConfig?.package || packageTarget
  const valuesForConnectionPackage = (values: Record<string, unknown>) => {
    if (!connectionConfig?.fields?.length) return values
    const allowed = new Set(connectionConfig.fields.map(field => field.name))
    return Object.fromEntries(
      Object.entries(values).filter(([name]) => allowed.has(name))
    )
  }
  const scheduleConnectionSave = useAutoSave<Record<string, unknown>>(next => {
    if (!connectionPackage || !connectionConfig?.fields?.length) return
    return onSavePackageConfig(
      connectionPackage,
      valuesForConnectionPackage(next)
    )
  })
  const scheduleLoginSave = useAutoSave<{
    login: string
    packageName: string
  }>(({ login, packageName }) => {
    if (!login.trim()) return
    return onSaveLogin(login, packageName)
  })
  const updateConnectionValue = (name: string, value: unknown) => {
    const next = { ...connectionValues, [name]: value }
    setConnectionValues(next)
    scheduleConnectionSave(next)
    // A stale "请先填写必填项" banner from a previous start attempt must not
    // outlive the edit that resolves it; the start button and the click-time
    // validation share the same check, so once the banner is actionable it is
    // already contradictory.
    if (loginDialogError) setLoginDialogError('')
  }
  const ask = (label: string, note: string, execute: () => void) =>
    setPending({ label, note, execute })
  const repairRuntime = async (mode: string) => {
    try {
      const plan = await loadRuntimeRepair({ root, mode }, false).unwrap()
      if (plan.blocked.length) {
        setValidationTitle('无法自动修复')
        setValidationMessage(plan.blocked.join('。'))
        return
      }
      const apply = async (confirmOverrides: boolean) => {
        try {
          const result = await applyRuntimeRepair({
            root,
            mode,
            confirmOverrides
          }).unwrap()
          setValidationTitle(
            result.phase === 'healthy' ? '修复完成' : '修复结果'
          )
          setValidationMessage(result.output || result.diagnostics.join('。'))
          await onRefreshOverview()
        } catch (reason) {
          setValidationTitle('修复未完成')
          setValidationMessage(
            operationErrorMessage(reason, '修复失败，已尝试恢复运行配置。')
          )
        }
      }
      const details =
        [...plan.automatic, ...plan.requiresConfirmation].join('；') ||
        '当前运行配置无需修改。'
      if (plan.requiresConfirmation.length) {
        ask('确认覆盖自定义运行配置', details, () => {
          void apply(true)
        })
      } else {
        await apply(false)
      }
    } catch (reason) {
      setValidationTitle('无法读取修复诊断')
      setValidationMessage(
        operationErrorMessage(reason, '无法生成运行修复计划。')
      )
    }
  }
  const confirm = () => {
    pending?.execute()
    setPending(null)
  }
  // "谁最后启动谁为准": starting a new mode automatically stops the previous
  // one (the backend stops a running PM2 service before a local start, and a
  // local process before a background start). No upfront block here.
  const askStart = async (
    action: string,
    label: string,
    note: string,
    requireLogin = false
  ) => {
    try {
      // Bypass the 1-hour query cache so a just-installed connection package is
      // already reflected when the start dialog opens.
      setValidationTitle('运行前配置不完整')
      const preflight = await loadRuntimePreflight(root, false).unwrap()
      await refreshPorts()
      const freshOverview = await onRefreshOverview()
      const platform = (freshOverview?.platforms ?? []).find(
        item => item.id === preflight.login
      )
      setCustomLogin(preflight.login)
      setSelectedPlatform(platform?.id ?? (preflight.login ? '__custom__' : ''))
      setCustomPackage(platform?.package ?? '')
      setConnectionConfig(null)
      setConnectionValues({})
      if (platform?.installed && platform.package)
        void loadConnectionConfig(platform.package)
      setLoginDialogError('')
      setLoginChoice({ action, label, note, preflight, requireLogin })
    } catch (reason) {
      setValidationMessage(
        operationErrorMessage(reason, '无法完成运行前检查。')
      )
    }
  }
  askStartRef.current = askStart
  const handledLiveLoginRequest = useRef(0)
  useEffect(() => {
    if (
      !liveLoginRequest ||
      handledLiveLoginRequest.current === liveLoginRequest
    )
      return
    handledLiveLoginRequest.current = liveLoginRequest
    void askStartRef.current(
      'app',
      '登录并启动机器人',
      '在线聊天需要机器人以登录连接运行；启动后可重新打开聊天。',
      true
    )
  }, [liveLoginRequest])
  const closeLoginDialog = () => {
    setLoginChoice(null)
    setLoginDialogError('')
  }
  const executeDependencyControl = async () => {
    if (!dependencyControl || dependencyControlBusy) return
    const name = dependencyControl.name.trim()
    if (!name) return
    const action =
      dependencyControl.mode === 'add'
        ? dependencyControl.scope === 'devDependencies'
          ? 'dependency-add-dev'
          : 'dependency-add'
        : `dependency-${dependencyControl.mode}`
    setDependencyControlBusy(true)
    try {
      if (await onRun(action, name, dependencyControl.version.trim())) {
        setDependencyControl(null)
      }
    } finally {
      setDependencyControlBusy(false)
    }
  }
  const loadConnectionConfig = async (packageName: string) => {
    if (!packageName) {
      setConnectionConfig(null)
      setConnectionValues({})
      return
    }
    try {
      const config = await loadPackageConfig({
        root,
        package: packageName
      }).unwrap()
      setConnectionConfig(config)
      setConnectionValues(current =>
        sameConfigValues(current, config.values) ? current : config.values
      )
    } catch (reason) {
      const message = operationErrorMessage(reason, '无法读取连接包配置。')
      // A config declaration is optional; it is valid to continue without a
      // form when the installed package declares no alemonjs.config fields.
      if (message.includes('没有声明 alemonjs.config')) {
        setConnectionConfig({
          package: packageName,
          fields: [],
          values: {},
          logo: ''
        })
        setConnectionValues({})
        return
      }
      setLoginDialogError(message)
    }
  }
  const choosePlatform = async (id: string) => {
    setSelectedPlatform(id)
    if (!id) {
      // "不选择" clears every login trace so the dialog looks untouched.
      setCustomLogin('')
      setCustomPackage('')
      setConnectionConfig(null)
      setConnectionValues({})
      setLoginDialogError('')
      return
    }
    if (id === '__custom__') {
      setLoginDialogError('')
      return
    }
    // Use the freshest installed flag, not the possibly-stale render snapshot,
    // so a package installed moments ago loads its config (with any saved
    // required values) instead of being treated as "not installed".
    const freshOverview = await onRefreshOverview()
    const platform = (
      freshOverview?.platforms ??
      overview?.platforms ??
      []
    ).find(item => item.id === id)
    if (platform) {
      setCustomLogin(platform.id)
      setCustomPackage(platform.package)
      setLoginDialogError('')
      void loadConnectionConfig(platform.package)
    }
  }
  const installSelectedConnection = async () => {
    if (!packageTarget) return
    setLoginDialogBusy(true)
    try {
      if (await onRun('install-connection', packageTarget)) {
        await onRefreshOverview()
        await loadConnectionConfig(packageTarget)
      }
    } catch (reason) {
      setLoginDialogError(operationErrorMessage(reason, '连接包安装未完成。'))
    } finally {
      setLoginDialogBusy(false)
    }
  }
  // Unified start action for the login dialog. It always saves the current
  // connection config (and login when one is chosen), then starts the robot.
  // Without a login it starts directly; with one it persists the required
  // fields silently before launching.
  const startFromDialog = async () => {
    if (!loginChoice || selectedPlatform === '__pending__') return
    // 登录值只来自用户的选择：已识别平台或自由输入。选择“不选择”时清空，
    // 直接无 login 启动，避免沿用文件里的旧登录连接。
    const login =
      customLogin.trim() ||
      (selectedPlatform && selectedPlatform !== '__custom__'
        ? selectedPlatform
        : '')
    const hasLogin = Boolean(login)
    if (loginChoice.requireLogin && !hasLogin) {
      setLoginDialogError('在线聊天必须选择或填写登录连接后才能启动。')
      return
    }
    const missing = (connectionConfig?.fields ?? [])
      .filter(
        field =>
          field.required &&
          !field.default &&
          isMissingConfigValue(connectionValues[field.name])
      )
      .map(field => field.description || field.name)
    if (hasLogin && missing.length) {
      setLoginDialogError(`请先填写必填项：${missing.join('、')} 再启动。`)
      return
    }
    setLoginDialogBusy(true)
    try {
      // Persist required fields silently when a connection package is selected,
      // then save the login before launching.
      if (connectionPackage && connectionConfig?.fields?.length) {
        if (
          !(await onSavePackageConfig(
            connectionPackage,
            valuesForConnectionPackage(connectionValues)
          ))
        )
          return
      }
      // “不选择”不是保留旧设置：必须清除配置文件中的 login/platform，
      // 否则机器人仍会启动此前的扫码连接。
      if (!(await onSaveLogin(login, login ? connectionPackage : ''))) return
      if (await onRun(loginChoice.action)) {
        await refreshPorts()
        closeLoginDialog()
      } else {
        setLoginDialogError(
          '启动未完成。请检查连接包和必填配置，或查看失败提示。'
        )
      }
    } catch (reason) {
      setLoginDialogError(
        operationErrorMessage(reason, '启动失败，请查看操作记录。')
      )
    } finally {
      setLoginDialogBusy(false)
    }
  }
  return {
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
    portStatus,
    portStatusBusy,
    portStatusError,
    refreshPorts,
    ask,
    pm2LocalRunning,
    askStart,
    repairRuntime
  } as const
}
