import { desktopPlatform } from '../../components/nativeWindow'

export type RobotResult = { output: string; path?: string; revision?: string }
// ConsolePayload splits the terminal's live process output from its static
// project context so the terminal can render them at different refresh rates.
export type ConsolePayload = {
  output: string
  snapshot: string
  running: boolean
  mode: string
  path?: string
  sessionId?: string
  startedAt?: string
}
export type RobotTask = {
  account?: string
  canCancel?: boolean
  canRetry?: boolean
  id: string
  root: string
  action: string
  status: 'running' | 'completed' | 'failed' | 'cancelled' | 'interrupted'
  output?: string
  error?: string
  createdAt?: string
  finishedAt?: string
}
export type PackageFact = {
  name: string
  version?: string
  declared: boolean
  installed: boolean
  enabled: boolean
  loadable: boolean
  source: string
  repository?: string
}
export type MarketResource = {
  id: string
  type: string
  subtype: string
  name: string
  description: string
  repositoryUrl: string
  installMode: 'git' | 'npm'
  packageName?: string
  ownerLogin?: string
  markdown?: string
}
export type CatalogGroup = {
  id: string
  title: string
  items: Array<{
    name: string
    description: string
    url: string
    install: string
  }>
}
export type CatalogVersions = { latest: string; versions: string[] }
export type PackageConfigField = {
  name: string
  type: string
  required: boolean
  description: string
  default?: unknown
  rules?: Array<{ pattern: string; message?: string }>
  config?: PackageConfigField[]
}
export type PackageConfig = {
  package: string
  namespace: string
  fields: PackageConfigField[]
  values: Record<string, unknown>
  configSource?: {
    readme?: string
    official?: string
    platform?: string
  }
  logo?: string
  commands?: Array<{ name: string; command: string }>
  webServerPort?: boolean
}
export type BotAppPage = {
  id: string
  package: string
  name: string
  description?: string
  logo?: string
  requiresServerPort?: boolean
}
export type LocalPackages = {
  items: Array<{
    name: string
    version?: string
    description?: string
    path: string
    valid: boolean
  }>
}
export type LocalPackageVersions = {
  source: 'git' | 'npm'
  current: string
  latest?: string
  versions: string[]
  labels?: Record<string, string>
  branch?: string
  ahead?: number
  dirty?: boolean
  page?: number
  hasMore?: boolean
}
export type LocalPackageStatus = {
  current?: string
  name: string
  enabled: boolean
  source: string
  branch?: string
  repository?: string
  dirty?: boolean
  ahead?: number
  workspaceEnabled: boolean
  configComplete: boolean
  issues: string[]
}
export type LocalPackageChange = { path: string; status: string }
export type LocalPackageStash = {
  ref: string
  createdAt: number
  message: string
}
export type RobotChatRecordSummary = {
  root: string
  messages: number
  tools: number
  lastActivity: number
  bytes: number
}
export type RobotChatSnapshot = {
  savedAt: number
  events: unknown[]
  tools: unknown[]
  drafts: Record<string, string>
  favorites: unknown[]
  contacts: unknown[]
  spaces: unknown[]
  openedConversationIds: string[]
  preferences: unknown
}
export type ProjectRuntime = 'node' | 'bun'
export type RuntimeSwitchPlan = {
  current: ProjectRuntime
  target: ProjectRuntime
  version?: string
  packageManager: string
  revision: string
  changes: string[]
  blocked: string[]
  platform: string
  check: { id: string; name: string; status: string; suggestion: string }
}
export type RuntimeOverview = {
  name: string
  version: string
  packageManager: string
  runtime?: 'node' | 'bun'
  hasAppScript: boolean
  hasDevScript: boolean
  hasBuildScript: boolean
  hasStartScript: boolean
  pm2Configured: boolean
  dependenciesComplete: boolean
  platforms: Array<{
    id: string
    label: string
    package: string
    platformValue?: string
    declared: boolean
    installed: boolean
    version?: string
    source?: 'builtin' | 'declared'
    logo?: string
  }>
}
export type RobotDiagnosticOperation = {
  id: string
  account?: string
  root?: string
  source?: string
  action: string
  status: string
  createdAt: string
  finishedAt?: string
  progress: number
  error?: string
}
export type RobotDiagnosticTask = RobotDiagnosticOperation & {
  steps?: { at: string; progress: number; message: string }[]
  lines: string[]
}
export type RobotDiagnosticLogs = {
  lines: { source: string; text: string; timestamp?: string }[]
  truncated: boolean
  hasOlder: boolean
}
export type RobotDiagnosticSignal = { state: string; evidence: string }
export type RobotMonitoring = {
  enabled: boolean
  running: boolean
  webhook: boolean
  unavailable?: boolean
  total: number
  incidents: {
    id: string
    process: string
    occurrences: number
    sample: string
    firstSeen: string
    lastSeen: string
  }[]
}
export type RobotDiagnosticReport = {
  monitoring?: RobotMonitoring
  observedAt: string
  project?: RuntimeOverview
  preflight?: { login: string; missing: string[] }
  localRuntime?: RobotDiagnosticOperation
  pm2: {
    state: 'unavailable' | 'daemon_offline' | 'unregistered' | 'registered'
    processes: {
      id: number
      name: string
      status: string
      pid: number
      restarts: number
      memoryBytes: number
      cpuPercent: number
    }[]
  }
  platformConnection: RobotDiagnosticSignal
  ports: {
    kind: string
    label: string
    port: number
    configuredPort?: number
    actualPort?: number
    tcp: RobotDiagnosticSignal
    ownership: RobotDiagnosticSignal
    applicationReadiness: RobotDiagnosticSignal
    httpStatus?: number
  }[]
  recentOperations: RobotDiagnosticOperation[]
  findings: { code: string; message: string; taskId?: string }[]
}
export type PM2Status = {
  configured: boolean
  managed: boolean
  running: boolean
  status?: string
}
export type PM2Process = {
  id: number
  name: string
  namespace: string
  status: string
  pid: number
  memory: number
  cpu: number
  uptime: number
  restarts: number
  script: string
  cwd: string
  runtime?: 'node' | 'bun'
  runtimeVersion?: string
}
export type SystemNetworkMode = 'auto' | 'direct' | 'proxy'
export const desktopNetworkSaved = 'alx:desktop-network-saved'
export const desktopNetworkTimeout =
  desktopPlatform === 'mac' ? 5000 : undefined
export type SystemNetworkGroup = { id: string; candidates: string[] }
export type SystemNetworkDefinition = {
  id: string
  label: string
  probe: string
  mirrors: boolean
}
export type SystemNetworkGroupState = {
  id: string
  state: 'idle' | 'checking' | 'ready' | 'unavailable'
  current: string
  latencyMs: number
  checkedAt: string
  candidates: { url: string; ok: boolean; latencyMs: number; message: string }[]
}
export type SystemNetworkStatus = {
  revision: number
  definitions: SystemNetworkDefinition[]
  groups: SystemNetworkGroupState[]
}
export type SystemNetworkSettings = {
  version: 2
  revision: number
  mode: SystemNetworkMode
  automatic: { groups: SystemNetworkGroup[] }
  proxy: {
    legacyId?: string
    url: string
    hasCredentials?: boolean
    credentials?: 'preserve' | 'replace' | 'remove'
    username?: string
    password?: string
  }
  migration?: {
    pending: boolean
    proxies: string[]
    choices?: { id: string; url: string; hasCredentials: boolean }[]
  }
  confirmMigration?: boolean
}
export type SystemNetworkCheck = {
  ok: boolean
  target: string
  status?: number
  latencyMs?: number
  message: string
}
export function networkConfigBody(settings: SystemNetworkSettings) {
  return {
    version: settings.version,
    revision: settings.revision,
    mode: settings.mode,
    automatic: settings.automatic,
    proxy: settings.proxy,
    confirmMigration: settings.confirmMigration
  }
}
export type DependencySourcePreset = {
  id: string
  name: string
  description: string
}
export type DependencySourceBackup = {
  id: string
  createdAt: string
  preset: string
  target: string
  checksum?: string
}
export type DependencySourceStatus = {
  supported: boolean
  writable: boolean
  mode: 'readonly' | 'legacy-cleanup'
  checksAvailable: boolean
  os: string
  distribution: string
  architecture: string
  manager: string
  reason?: string
  target?: string
  activePreset?: string
  managed: boolean
  legacyManagedSource: boolean
  cleanupAvailable: boolean
  sameNameUnmanaged: boolean
  serverBuild?: string
  frontendBuild?: string
  presets: DependencySourcePreset[]
  backups: DependencySourceBackup[]
}
export type DependencySourceCheck = {
  ok: boolean
  url: string
  status?: number
  latencyMs?: number
  message: string
}
export type DependencySourceTask = {
  id: string
  action: string
  status: 'running' | 'completed' | 'failed'
  output?: string
  error?: string
  progress: number
  steps?: Array<{ at: string; progress: number; message: string }>
  createdAt: string
  finishedAt?: string
}
export type SystemRedisStatus = {
  mode:
    | 'private-running'
    | 'fallback-running'
    | 'preparing-runtime'
    | 'migrating'
    | 'external-reused'
    | 'stopped'
    | 'disabled'
    | 'failed'
  phase?: string
  ownership: 'alemonx' | 'external' | 'none'
  implementation?: 'MiniRedis' | 'Redis'
  running: boolean
  managed: boolean
  external: boolean
  skipped: boolean
  port: number
  address: string
  message: string
  autoStart: boolean
  disabled: boolean
  persistent: boolean
  lastSaved?: string
  nativeSupported: boolean
  nativeInstalled: boolean
  nativeRunning: boolean
  nativeEnabled: boolean
  nativeService?: string
  privateInstalled: boolean
  privateRunning: boolean
  runtimePath?: string
  runtimeVersion?: string
  retryable: boolean
  taskId?: string
  connectionUri?: string
}
export type SystemCurrentRobot = {
  root: string
  name: string
} | null
export type GitAction =
  | 'fetch'
  | 'pull'
  | 'push'
  | 'commit'
  | 'stage'
  | 'unstage'
  | 'restore'
  | 'stash-save'
  | 'stash-apply'
  | 'stash-drop'
  | 'merge'
  | 'merge-abort'
  | 'branch-create'
  | 'branch-switch'
  | 'branch-track'
  | 'branch-delete'
  | 'tag-create'
  | 'tag-push'
  | 'tag-delete'
  | 'remote-add'
  | 'remote-set-url'
  | 'remote-remove'
  | 'identity-set'
export type GitActionInput = {
  root: string
  action: GitAction
  value?: string
  message?: string
  paths?: string[]
  indexRevision?: string
  expectedBranch?: string
  remote?: string
}
export type GitChange = {
  status: string
  path: string
  originalPath?: string
  staged: boolean
  unstaged: boolean
  conflict: boolean
}
export type GitWorkspace = {
  root: string
  repository: boolean
  gitRoot?: string
  atRepositoryRoot: boolean
  remote?: string
  branch?: string
  upstream?: string
  remoteReachable: boolean
  remoteSynced: boolean
  remoteChecked: boolean
  ahead: number
  behind: number
  authorName?: string
  authorEmail?: string
  indexRevision?: string
  mergeInProgress: boolean
  historyHasMore: boolean
  changes: GitChange[]
  stashes: Array<{ sha: string; ref: string; subject: string }>
  remoteName?: string
  remoteAdvice?: string
  branches: Array<{ name: string; current: boolean; upstream?: string }>
  remoteBranches: Array<{ name: string; remote: string; branch: string }>
  commits: Array<{
    sha: string
    shortSha: string
    subject: string
    createdAt: string
  }>
  tags: Array<{ name: string; subject?: string; createdAt?: string }>
  remotes: Array<{ name: string; url: string }>
}
export type GitDiff = {
  path: string
  status: string
  diff: string
  binary: boolean
  untracked: boolean
  missing: boolean
  truncated: boolean
}
export type RuntimePreflight = {
  login: string
  package?: string
  missing: string[]
  summary: string[]
  dependenciesComplete: boolean
}
export type RuntimeRepairPlan = {
  phase: string
  profile: string
  mode: string
  automatic: string[]
  requiresConfirmation: string[]
  blocked: string[]
  diagnostics: string[]
}
export type RuntimeRepairResult = RuntimeRepairPlan & {
  backupPath?: string
  output?: string
}
export type RobotPortStatus = {
  kind: string
  label: string
  port: number
  configuredPort?: number
  actualPort?: number
  configured: boolean
  drifted?: boolean
  source?: string
  occupied: boolean
  pid?: number
  process?: string
  owned?: boolean
  error?: string
}
export type PackageManifest = {
  name: string
  version: string
  description: string
  homepage: string
  repository: string
  license: string
  private: boolean
  access: string
  packageManager: string
  moduleType: string
  workspacesEnabled: boolean
  workspaces: string[]
  alemonjsConfig?: PackageConfigField[]
  alemonjsConfigSourceReadme: string
  alemonjsConfigSourceOfficial: string
  alemonjsConfigSourcePlatform: string
  alemonjsDesktopLogo: string
  alemonjsWebRoot: string
  alemonjsWebServerPort: boolean
}
export type SetupPlugin = {
  id: string
  name: string
  version: string
  description?: string
  platforms?: string[]
  navigation: { label: string; icon?: string; order?: number }
  web?: { root: string }
  runnable: boolean
  enabled: boolean
  online?: boolean
  // Filled only for a locally discovered (therefore installed) system plugin.
  // This is the registry's actual directory, not a guessed cache path.
  source?: string
  /** Host-derived installation provenance. Never comes from alx.json. */
  installMode?:
    'managed-release' | 'legacy-local' | 'local-upload' | 'development'
  installOrigin?:
    | 'release'
    | 'legacy-local'
    | 'legacy-config'
    | 'legacy-migration'
    | 'upload'
    | 'source'
  installedTag?: string
  fingerprint?: string
  developmentSource?: boolean
  developmentWebProxy?: boolean
}
export type SetupPluginDevelopment = {
  id: string
  name: string
  source: string
  registered: boolean
  running: boolean
  state:
    | 'registered'
    | 'starting'
    | 'running'
    | 'stopping'
    | 'stopped'
    | 'building'
    | 'failed'
  busy: boolean
  runner?: string
  webMode?: string
  buildAvailable: boolean
  webUrl?: string
  webPort?: number
  sourceType: string
  privileges?: string[]
  services?: { id: string; port?: number; running: boolean; restart?: string }[]
  lastError?: string
  updatedAt: string
}
export type SetupPluginRelease = {
  tag: string
  name: string
  url: string
  publishedAt: string
  assets: Array<{
    name: string
    url: string
    size: number
    sha256?: string
    compatible: boolean
  }>
}
export type SetupPluginVersion = {
  tag: string
  asset: string
  size: number
  archiveSha256?: string
  fingerprint?: string
  active: boolean
  cached: boolean
  lastUsedAt?: string
}
export type SetupPluginCacheSummary = {
  bytes: number
  limit: number
  entries: number
  maxPerPlugin: number
}
export type PluginDownloadCacheSummary = {
  bytes: number
  limit: number
  entries: number
}
export type NVMNodeStatus = {
  available: boolean
  fixed?: boolean
  versions: string[]
  activeVersion?: string
  recommendedVersion: string
  recommendedInstalled: boolean
  latestVersion?: string
  latestInstalled: boolean
}
export type BunRuntimeStatus = {
  check: {
    id: string
    name: string
    status: string
    detail: string
    suggestion: string
  }
  version?: string
  path?: string
  managed: boolean
  platform: string
  container: boolean
}
export type PythonRuntimeStatus = {
  available: boolean
  fixed?: boolean
  versions: string[]
  activeVersion?: string
}

export type McpGrant = { profile: string; roots?: string[] }
export type SystemMcpStatus = {
  grant?: McpGrant
  robots?: { path: string; name: string }[]
  canControl: boolean
  canIssueToken: boolean
  hasToken: boolean
  account?: string
  running: boolean
  autoStart: boolean
  managed: boolean
  url: string
}
