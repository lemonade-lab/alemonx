import { queryEndpoint, mutationEndpoint } from '../queryClient'
import {
  type RobotResult,
  type ConsolePayload,
  type RobotTask,
  type BotAppPage,
  type ProjectRuntime,
  type RuntimeSwitchPlan,
  type RuntimeOverview,
  type RobotDiagnosticTask,
  type RobotDiagnosticLogs,
  type RobotMonitoring,
  type RobotDiagnosticReport,
  type PM2Status,
  type PM2Process,
  type RuntimePreflight,
  type RuntimeRepairPlan,
  type RuntimeRepairResult,
  type RobotPortStatus
} from './contracts'

export const controlRobotTaskEndpoint = /* @__PURE__ */ mutationEndpoint<
  { id?: string },
  { id: string; action: 'cancel' | 'retry' }
>('controlRobotTask', {
  query: body => ({ url: 'robot/tasks/control', method: 'POST', body }),
  invalidatesTags: ['OperationTasks']
})
export const useControlRobotTaskMutation = controlRobotTaskEndpoint.useWrite

export const robotTasksEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotTask[],
  void
>('robotTasks', {
  query: () => 'robot/tasks?summary=1',
  providesTags: ['OperationTasks']
})
export const useRobotTasksQuery = robotTasksEndpoint.useRead

export const robotTaskEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotTask,
  string
>('robotTask', {
  // Changing the selected ID reuses the observer. Revalidate cached output
  // on key changes even when no stream events arrive during a reconnect.
  staleTime: 0,
  query: id => `robot/tasks?${new URLSearchParams({ id })}`,
  providesTags: ['OperationTasks']
})
export const useRobotTaskQuery = robotTaskEndpoint.useRead
export const useLazyRobotTaskQuery = robotTaskEndpoint.useLazy

export const robotConsoleEndpoint = /* @__PURE__ */ queryEndpoint<
  ConsolePayload,
  { root: string; refresh?: boolean; taskId?: string }
>('robotConsole', {
  query: ({ root, refresh, taskId }) => {
    const params = new URLSearchParams({ root })
    if (refresh) params.set('refresh', '1')
    if (taskId) params.set('taskId', taskId)
    return `robot/console?${params}`
  }
})
export const useLazyRobotConsoleQuery = robotConsoleEndpoint.useLazy

export const robotRuntimeEndpoint = /* @__PURE__ */ queryEndpoint<
  RuntimeOverview,
  string
>('robotRuntime', {
  staleTime: 15000,
  query: root => `robot/runtime?${new URLSearchParams({ root })}`,
  keepUnusedDataFor: 20,
  providesTags: (_result, _error, root) => [{ type: 'Runtime', id: root }]
})
export const useRobotRuntimeQuery = robotRuntimeEndpoint.useRead

export const setRobotMonitoringEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotMonitoring,
  { root: string; enabled: boolean }
>('setRobotMonitoring', {
  query: body => ({ url: 'robot/monitoring', method: 'POST', body }),
  invalidatesTags: (_result, _error, { root }) => [
    { type: 'RobotDiagnostics', id: root }
  ]
})
export const useSetRobotMonitoringMutation = setRobotMonitoringEndpoint.useWrite

export const robotDiagnosticsEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotDiagnosticReport,
  string
>('robotDiagnostics', {
  providesTags: (_result, _error, root) => [
    { type: 'RobotDiagnostics', id: root }
  ],
  query: root => `robot/diagnostics?${new URLSearchParams({ root })}`
})
export const useRobotDiagnosticsQuery = robotDiagnosticsEndpoint.useRead

export const robotDiagnosticTaskEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotDiagnosticTask,
  { root: string; taskId: string }
>('robotDiagnosticTask', {
  query: params => `robot/diagnostics?${new URLSearchParams(params)}`
})
export const useRobotDiagnosticTaskQuery = robotDiagnosticTaskEndpoint.useRead

export const robotDiagnosticLogsEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotDiagnosticLogs,
  { root: string; source: 'all' | 'err' }
>('robotDiagnosticLogs', {
  query: params =>
    `robot/diagnostics?${new URLSearchParams({ ...params, view: 'pm2-logs' })}`
})
export const useRobotDiagnosticLogsQuery = robotDiagnosticLogsEndpoint.useRead

export const robotPM2StatusEndpoint = /* @__PURE__ */ queryEndpoint<
  PM2Status,
  string
>('robotPM2Status', {
  staleTime: 15000,
  query: root => `robot/pm2-status?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [{ type: 'Runtime', id: root }]
})
export const useRobotPM2StatusQuery = robotPM2StatusEndpoint.useRead

export const robotPM2ProcessesEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: PM2Process[] },
  string
>('robotPM2Processes', {
  staleTime: 15000,
  query: root => `robot/pm2-processes?${new URLSearchParams({ root })}`
})
export const useRobotPM2ProcessesQuery = robotPM2ProcessesEndpoint.useRead

type AppPortInfo = {
  port: number
  configured: boolean
  configuredPort?: number
  actualPort?: number
  drifted?: boolean
  source?: string
}

export const appPortEndpoint = /* @__PURE__ */ queryEndpoint<
  AppPortInfo,
  string
>('appPort', {
  query: root => `robot/app-port?${new URLSearchParams({ root })}`
})
export const useStartAppService = mutationEndpoint<AppPortInfo, string>(
  'startAppService',
  {
    query: root => ({
      url: `robot/app-port?${new URLSearchParams({ root })}`,
      method: 'POST',
      body: { action: 'server.start' },
      timeout: 10000
    })
  }
).useWrite
export const useAppPortQuery = appPortEndpoint.useRead
export const useLazyAppPortQuery = appPortEndpoint.useLazy

export const robotAppsEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: string[] },
  string
>('robotApps', {
  query: root => `robot/apps?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [
    { type: 'RobotFile', id: `${root}:alemon.config.yaml` }
  ]
})
export const useRobotAppsQuery = robotAppsEndpoint.useRead

export const botAppPagesEndpoint = /* @__PURE__ */ queryEndpoint<
  BotAppPage[],
  string
>('botAppPages', {
  query: root => `robot/webviews?${new URLSearchParams({ root })}`
})
export const useBotAppPagesQuery = botAppPagesEndpoint.useRead

export const robotAppPortProbeEndpoint = /* @__PURE__ */ queryEndpoint<
  { reachable: boolean; port: number },
  string
>('robotAppPortProbe', {
  query: root => `robot/app-port?${new URLSearchParams({ root, probe: '1' })}`
})
export const useRobotAppPortProbeQuery = robotAppPortProbeEndpoint.useRead

export const useStartSandbox = mutationEndpoint<
  { port: number; sandbox: boolean },
  string
>('startSandbox', {
  query: root => ({
    url: `robot/test-port?${new URLSearchParams({ root })}`,
    method: 'POST',
    body: { action: 'sandbox.start' },
    timeout: 45000
  })
}).useWrite

export const testPortEndpoint = /* @__PURE__ */ queryEndpoint<
  {
    port: number
    configured: boolean
    configuredPort?: number
    actualPort?: number
    drifted?: boolean
    source?: string
    sandbox?: boolean
  },
  string
>('testPort', {
  query: root => `robot/test-port?${new URLSearchParams({ root })}`
})
export const useTestPortQuery = testPortEndpoint.useRead
export const useLazyTestPortQuery = testPortEndpoint.useLazy

export const robotTestPortProbeEndpoint = /* @__PURE__ */ queryEndpoint<
  { reachable: boolean; port: number; sandbox?: boolean },
  string
>('robotTestPortProbe', {
  query: root => `robot/test-port?${new URLSearchParams({ root, probe: '1' })}`
})
export const useRobotTestPortProbeQuery = robotTestPortProbeEndpoint.useRead

export const robotPortsEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: RobotPortStatus[]; framework?: { version: string; sandbox: boolean; control: boolean } },
  string
>('robotPorts', {
  query: root => `robot/ports?${new URLSearchParams({ root })}`
})
export const useLazyRobotPortsQuery = robotPortsEndpoint.useLazy

export const setAppEnabledEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; package: string; enabled: boolean }
>('setAppEnabled', {
  query: ({ root, package: packageName, enabled }) => ({
    url: `robot/apps?${new URLSearchParams({ root })}`,
    method: 'POST',
    body: { package: packageName, enabled }
  }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'RobotFile', id: `${body.root}:alemon.config.yaml` }
  ]
})
export const useSetAppEnabledMutation = setAppEnabledEndpoint.useWrite

export const moveAppEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; source: string; target: string; after: boolean }
>('moveApp', {
  query: ({ root, ...body }) => ({
    url: `robot/apps?${new URLSearchParams({ root })}`,
    method: 'PATCH',
    body
  }),
  invalidatesTags: (_result, _error, { root }) => [
    { type: 'RobotFile', id: `${root}:alemon.config.yaml` }
  ]
})
export const useMoveAppMutation = moveAppEndpoint.useWrite

export const saveAppPortEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; port: number }
>('saveAppPort', {
  query: ({ root, port }) => ({
    url: `robot/app-port?${new URLSearchParams({ root })}`,
    method: 'POST',
    body: { port }
  }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'RobotFile', id: `${body.root}:alemon.config.yaml` },
    { type: 'Runtime', id: body.root }
  ]
})
export const useSaveAppPortMutation = saveAppPortEndpoint.useWrite

export const saveTestPortEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; port: number }
>('saveTestPort', {
  query: ({ root, port }) => ({
    url: `robot/test-port?${new URLSearchParams({ root })}`,
    method: 'POST',
    body: { port }
  }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'RobotFile', id: `${body.root}:alemon.config.yaml` },
    { type: 'Runtime', id: body.root }
  ]
})
export const useSaveTestPortMutation = saveTestPortEndpoint.useWrite

export const robotRuntimePreflightEndpoint = /* @__PURE__ */ queryEndpoint<
  RuntimePreflight,
  string
>('robotRuntimePreflight', {
  query: root => `robot/runtime/preflight?${new URLSearchParams({ root })}`
})
export const useLazyRobotRuntimePreflightQuery =
  robotRuntimePreflightEndpoint.useLazy

export const robotRuntimeRepairEndpoint = /* @__PURE__ */ queryEndpoint<
  RuntimeRepairPlan,
  { root: string; mode: string }
>('robotRuntimeRepair', {
  query: ({ root, mode }) =>
    `robot/runtime/repair?${new URLSearchParams({ root, mode })}`
})
export const useLazyRobotRuntimeRepairQuery = robotRuntimeRepairEndpoint.useLazy

export const applyRuntimeRepairEndpoint = /* @__PURE__ */ mutationEndpoint<
  RuntimeRepairResult,
  { root: string; mode: string; confirmOverrides: boolean }
>('applyRuntimeRepair', {
  query: body => ({ url: 'robot/runtime/repair', method: 'POST', body }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'Runtime', id: body.root }
  ]
})
export const useApplyRuntimeRepairMutation = applyRuntimeRepairEndpoint.useWrite

export const robotRuntimeSwitchEndpoint = /* @__PURE__ */ queryEndpoint<
  RuntimeSwitchPlan,
  { root: string; target: ProjectRuntime }
>('robotRuntimeSwitch', {
  query: args => `robot/runtime/switch?${new URLSearchParams(args)}`,
  keepUnusedDataFor: 0
})
export const useLazyRobotRuntimeSwitchQuery = robotRuntimeSwitchEndpoint.useLazy

export const applyRobotRuntimeSwitchEndpoint = /* @__PURE__ */ mutationEndpoint<
  { runtime: ProjectRuntime },
  { root: string; target: ProjectRuntime; revision: string }
>('applyRobotRuntimeSwitch', {
  query: body => ({ url: 'robot/runtime/switch', method: 'POST', body }),
  invalidatesTags: (_result, error, { root }) =>
    error
      ? []
      : [
          { type: 'Runtime', id: root },
          { type: 'PackageConfig', id: root },
          { type: 'PackageManifest', id: root }
        ]
})
export const useApplyRobotRuntimeSwitchMutation =
  applyRobotRuntimeSwitchEndpoint.useWrite

export const liveDiagnosticsEndpoint = /* @__PURE__ */ queryEndpoint<
  {
    plugins?: Array<{
      name: string
      version?: string
      installed: boolean
      enabled: boolean
      ready: boolean
      status: string
      commands: number
      advice?: string
      configComplete?: boolean
    }>
    messages?: Array<{
      id: string
      time: number
      result: string
      advice?: string
      truncated?: boolean
      steps: Array<{ ms: number; label: string; plugin?: string }>
    }>
  },
  { root: string; view: 'plugins' | 'messages' }
>('liveDiagnostics', {
  query: args => 'robot/diagnostics?' + new URLSearchParams(args)
})
export const useLiveDiagnosticsQuery = liveDiagnosticsEndpoint.useRead

export type ComparisonScope = 'config' | 'conflicts' | 'environment'
type Sample = {
  manager: string
  time: number
  runtime: string
  cwd: string
  executable: string
  truncated?: boolean
}
export const runtimeComparisonEndpoint = /* @__PURE__ */ queryEndpoint<
  {
    state?: string
    legacy?: boolean
    truncated?: boolean
    changes?: { key: string; advice: string }[]
    conflicts?: {
      trigger: string
      truncated?: boolean
      candidates: { app: string; kind: string; completed: number; replied: boolean }[]
    }[]
    current?: Sample
    previous?: Sample
    differences?: string[]
    missing?: string[]
    notice?: string
  },
  { root: string; view: ComparisonScope }
>('runtimeComparison', {
  query: args => 'robot/diagnostics?' + new URLSearchParams(args)
})
export const useRuntimeComparisonQuery = runtimeComparisonEndpoint.useRead

export type CheckScope = 'image' | 'duplicates' | 'container'
type DiagnosticImage = {
  canvas: boolean
  chromium: string
  font: boolean
  bytes: number
  delivery: string
}
type DiagnosticChecks = Partial<DiagnosticImage> & {
  multiple?: boolean
  partial?: boolean
  instances?: Array<{
    pid: number
    manager: string
    kind: string
    notice?: string
    report?: {
      findings: Array<{ plugin: string; kind: string; detail: string; count: number }>
      truncated?: boolean
    }
  }>
  container?: boolean
  addresses?: string[]
  address?: string
  port?: number
  reachable?: boolean | null
  configMounted?: boolean | null
  projectMounted?: boolean | null
  packagesMounted?: boolean | null
  accounts?: number
  offline?: number
  advice?: string[]
}
export const diagnosticChecksEndpoint = /* @__PURE__ */ queryEndpoint<
  DiagnosticChecks,
  {root:string;view:CheckScope}
>('diagnosticChecks', {
  query: args => 'robot/diagnostics?' + new URLSearchParams(args)
})
export const useDiagnosticChecksQuery = diagnosticChecksEndpoint.useRead
export const sendTestImageEndpoint = /* @__PURE__ */ mutationEndpoint<
  DiagnosticImage,
  {root:string;botId:string;channel:boolean;destination:string;confirm:true}
>('sendTestImage', {
  query: ({root,...body}) => ({url:'robot/diagnostics?'+new URLSearchParams({root,view:'send-image'}),method:'POST',body})
})
export const useSendTestImageMutation = sendTestImageEndpoint.useWrite
