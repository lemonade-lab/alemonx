import { InstallProgress } from './InstallProgress'
import { NativeSelect, TextInput } from '../../components/ui/fields'
import { guideStepPath } from '../../lib/routePaths'
import { useWorkbench } from '../../store/guideStore'
import { RefreshButton } from '../../components/RefreshButton'
import { OfficialExtensionChoices } from '../../components/OfficialResources'
import { useResourceOptionsQuery } from '../../store/workspaceApi'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useNavigate, useRouteParams } from '../../hooks/useWorkbenchRoute'
import {
  setDeveloper,
  setProject,
  toggleCapability as toggleCapabilityAction,
  type RootState
} from '../../store/guideStore'
import { DirectoryPicker } from '../../components/DirectoryPicker'
import { DownloadProgress } from '../../components/DownloadProgress'
import { Button } from '../../components/Button'
import { projectPath } from '../../lib/projectPath'
import { useWorkspaceQuery, useReleasesQuery } from '../../store/workspaceApi'
import { GuideFlowNavigation, GuideProgress } from './GuideHome'
import { EnvironmentCheckPanel } from './EnvironmentCheckPanel'
import { guideIcons as icons } from './icons'
import { recommendReleaseAssets } from './releaseAssets'
import type {
  Check,
  Creation,
  Goal,
  Mirror,
  ProjectConfig,
  Release,
  Report
} from './types'
import { capabilityLabels, installRetry } from './guideHelpers'

const emptyReleases: Release[] = []

export function FlowView({
  loading,
  goal,
  report,
  reportVariant,
  checkFailed,
  checking,
  creating,
  creation,
  onSelect,
  onCheck,
  onCreate,
  onFix,
  registerBack,
  stepsTarget,
  progressTarget,
  onBack,
  onStepSelect
}: {
  loading: boolean
  goal?: Goal
  report: Report | null
  reportVariant?: string
  checkFailed: boolean
  checking: boolean
  creating: boolean
  creation: Creation | null
  onSelect: (id: string | null) => void
  onCheck: (variant?: string) => void
  onCreate: (config: ProjectConfig) => void
  onFix: (check: Check) => void
  registerBack: (handler: () => void) => void
  stepsTarget: HTMLDivElement | null
  progressTarget: HTMLDivElement | null
  onBack?: () => void
  onStepSelect: () => void
}) {
  const navigate = useNavigate()
  const params = useRouteParams()

  const {
    data: workspace,
    isError: workspaceError,
    refetch: reloadWorkspace
  } = useWorkspaceQuery()
  // A previously chosen "custom folder" is persisted by the preference store and
  // would otherwise silently divert every new robot away from the workspace
  // bots directory. Reset to the workspace option each time the wizard opens.
  useEffect(() => {
    setProject({ destinationMode: 'current', destination: '' })
  }, [])
  const config = useWorkbench((state: RootState) => state.guide.developer)
  const project = useWorkbench((state: RootState) => state.guide.project)
  const routedStep =
    params?.step && /^\d+$/.test(params.step) ? Number(params.step) : 0
  const [step, setStep] = useState(routedStep)
  const stepViewport = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (stepViewport.current) stepViewport.current.scrollTop = 0
  }, [goal?.id, step])
  const [webEdition, setWebEdition] = useState<'clean' | 'docker' | null>(
    null
  )
  const [projectRuntime, setProjectRuntime] = useState<'node' | 'bun'>(
    'node'
  )
  const [buildMode, setBuildMode] = useState<'npm' | 'git' | null>(null)
  const [selectedMirror, setSelectedMirror] = useState<Mirror | null>(null)
  const [releaseURL, setReleaseURL] = useState<string | null>(null)
  const [selectedAssetURL, setSelectedAssetURL] = useState<string | null>(
    null
  )
  const [browserDownloadNotice, setBrowserDownloadNotice] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const automaticCheck = useRef<string | null>(null)
  const capabilities = config.capabilities ?? []
  const [installExtensions, setInstallExtensions] = useState<string[]>([])
  const { data: officialExtensions } = useResourceOptionsQuery(
    'connector,js-plugin',
    { skip: goal?.id !== 'develop' && goal?.id !== 'install' }
  )
  const isDeveloper = goal?.id === 'develop'
  const isInstaller = goal?.id === 'install'
  const useBun = projectRuntime === 'bun'
  const releaseApp = goal?.id === 'web' && webEdition === 'clean' ? 'alx' : null
  const {
    data: releaseData,
    isError: releaseError,
    isFetching: releaseFetching,
    refetch: refetchReleases
  } = useReleasesQuery(releaseApp ?? '', {
    skip: !releaseApp
  })
  const releases = (releaseData as Release[] | null | undefined) ?? emptyReleases
  const webSteps =
    webEdition === 'clean'
      ? [
          '选择部署方式',
          '检查 Node.js 与 Git',
          '选择下载源',
          '选择版本',
          '选择安装包'
        ]
      : webEdition === 'docker'
        ? ['选择部署方式', '检查 Docker', 'Docker Compose 快速启动']
        : ['选择部署方式']
  const buildSteps =
    buildMode === 'npm'
      ? ['选择构建方式', '检查 npm 环境', 'NPM 构建']
      : buildMode === 'git'
        ? ['选择构建方式', '检查 Git 环境', 'Git 化构建']
        : ['选择构建方式']
  const downloadSteps =
    goal?.id === 'mobile'
      ? ['下载 Android 安装包']
      : selectedMirror
        ? ['选择镜像', '选择版本', '选择安装包']
        : ['选择镜像']
  const totalSteps = goal
    ? [
        '选择操作',
        ...(goal.id === 'web'
          ? webSteps
          : goal.id === 'build'
            ? buildSteps
            : goal.id === 'mobile'
              ? downloadSteps
              : goal.steps)
      ]
    : ['选择操作']
  const flowStep = step - 1
  const environmentVariant =
    goal?.id === 'web'
      ? webEdition
      : goal?.id === 'build'
        ? buildMode
        : useBun
          ? 'bun'
          : ''
  const isEnvironmentStep =
    ((isInstaller || isDeveloper) && flowStep === 0) ||
    ((goal?.id === 'web' || goal?.id === 'build') && flowStep === 1)
  const environmentReport = reportVariant === environmentVariant ? report : null
  const failedEnvironment = reportVariant === environmentVariant && checkFailed

  const setFlowStep = (value: number) => {
    const nextStep = Math.max(0, Math.min(value, totalSteps.length - 1))
    setStep(nextStep)
    if (goal) navigate(guideStepPath(goal.id,nextStep))
  }
  const next = () => setFlowStep(step + 1)
  const back = () => setFlowStep(step - 1)
  const choose = (key: keyof typeof config, value: string) =>
    setDeveloper({ [key]: value })
  const toggleCapability = (value: string) => toggleCapabilityAction(value)
  const custom = project.destinationMode === 'custom'
  const parent = custom ? project.destination : workspace?.bots
  const locationText = parent
    ? projectPath(parent, project.name)
    : workspaceError
      ? '无法读取默认保存位置'
      : '正在读取保存位置…'
  const saveLocation = (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center justify-between gap-2 text-[0.82rem] text-(--theme-text-secondary)">
        <strong id="save-location-label">保存位置</strong>
        {custom && (
          <button
            type="button"
            className="text-xs text-(--theme-accent-text) hover:underline"
            onClick={() =>
              setProject({ destinationMode: 'current', destination: '' })
            }
          >
            恢复默认
          </button>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <output
          aria-labelledby="save-location-label"
          className="min-w-0 flex-1 rounded-lg border border-(--theme-border-default) bg-(--theme-surface-raised) px-3 py-2 text-sm leading-5 text-(--theme-text-strong) [overflow-wrap:anywhere] select-text"
        >
          {locationText}
        </output>
        <Button
          type="button"
          className="shrink-0"
          onClick={() => setPickerOpen(true)}
        >
          浏览…
        </Button>
      </div>
      {!parent && workspaceError && (
        <Button type="button" onClick={() => void reloadWorkspace()}>
          重新读取
        </Button>
      )}
      {pickerOpen && (
        <DirectoryPicker
          open
          title="选择保存位置"
          destinationProject={{ name: project.name, destination: parent ?? '' }}
          multiple={false}
          onClose={() => setPickerOpen(false)}
          onSelect={([destination]) => {
            setProject(
              destination === workspace?.bots
                ? { destinationMode: 'current', destination: '' }
                : { destinationMode: 'custom', destination }
            )
            setPickerOpen(false)
          }}
        />
      )}
    </div>
  )
  useEffect(() => {
    if (routedStep !== step) setStep(routedStep)
  }, [routedStep, step, setStep])
  useEffect(() => {
    const key = `${goal?.id}:${environmentVariant ?? ''}`
    if (
      isEnvironmentStep &&
      environmentVariant !== null &&
      automaticCheck.current !== key
    ) {
      automaticCheck.current = key
      onCheck(environmentVariant)
    }
  }, [environmentVariant, goal?.id, isEnvironmentStep, onCheck])
  useEffect(() => {
    if (!releaseApp) return
    setReleaseURL(releases[0]?.url ?? null)
    setSelectedAssetURL(null)
  }, [releaseApp, releases, setReleaseURL, setSelectedAssetURL])
  const mirrorURL = (mirror: Mirror | null, url: string) => {
    if (!mirror) return url
    const index = mirror.url.indexOf('https://github.com')
    return index === -1 ? url : mirror.url.slice(0, index) + url
  }
  const releasePicker = () => (
    <div className="release-picker">
      <label className="release-picker-label">
        <span>
          选择版本
          {!releases.length && !releaseError && releaseFetching && (
            <small>读取中…</small>
          )}
          {!releases.length && releaseError && (
            <small
              className="text-(--theme-danger-text)"
              title="正式版本列表获取失败，可能是网络或代理问题。"
            >
              读取失败
              <RefreshButton
                label="重试"
                onClick={() => void refetchReleases()}
              />
            </small>
          )}
        </span>
        <NativeSelect
          value={releaseURL ?? ''}
          onChange={event => {
            setReleaseURL(event.target.value)
            setSelectedAssetURL(null)
          }}
        >
          {releases.map(item => (
            <option value={item.url} key={item.tag}>
              {item.tag} · {item.name}
            </option>
          ))}
        </NativeSelect>
      </label>
    </div>
  )
  const selectedRelease = releases.find(item => item.url === releaseURL)
  const releaseAssets = recommendReleaseAssets(
    selectedRelease?.assets ?? [],
    navigator.userAgent.toLowerCase()
  )
  const assetPicker = () => (
    <>
      <h1>选择安装包</h1>
      <div className="grid gap-2.5 my-5 asset-list">
        {releaseAssets.assets.map(asset => (
          <button
            className={
              selectedAssetURL === asset.url ? 'choice selected' : 'choice'
            }
            key={asset.url}
            onClick={() => setSelectedAssetURL(asset.url)}
          >
            <strong>
              {asset.name}
              {releaseAssets.isRecommended(asset) && <em>推荐</em>}
            </strong>
            <small>
              {asset.size
                ? `${(asset.size / 1024 / 1024).toFixed(1)} MB`
                : 'GitHub 安装包'}
            </small>
          </button>
        ))}
      </div>
      {selectedRelease && releaseAssets.assets.length === 0 && (
        <p>该版本没有可直接下载的安装包，请返回选择其他版本。</p>
      )}
      {browserDownloadNotice && (
        <DownloadProgress
          handoff
          label="已开始浏览器下载"
          detail={browserDownloadNotice}
        />
      )}
    </>
  )
  const environmentPage = (chooseRuntime = false) => (
    <EnvironmentCheckPanel
      report={environmentReport}
      checking={checking}
      failed={failedEnvironment}
      runtime={
        chooseRuntime
          ? {
              value: projectRuntime,
              onChange: value => {
                automaticCheck.current = null
                setProjectRuntime(value)
              }
            }
          : undefined
      }
      onCheck={() => onCheck(environmentVariant ?? undefined)}
      onFix={onFix}
    />
  )
  const developerPage = () => {
    const choices = (
      title: string,
      items: Array<[string, string]>,
      key: keyof typeof config
    ) => (
      <>
        <h1>{title}</h1>
        <div className="grid gap-2.5 my-5">
          {items.map(([value, label]) => (
            <button
              className={
                String(config[key]) === value ? 'choice selected' : 'choice'
              }
              key={value}
              aria-pressed={String(config[key]) === value}
              onClick={() => choose(key, value)}
            >
              <strong>{label}</strong>
            </button>
          ))}
        </div>
      </>
    )
    switch (flowStep) {
      case 0:
        return environmentPage(true)
      case 1:
        return (
          <>
            <h1>项目名称和位置</h1>
            <div className="project-fields">
              <label>
                项目名称
                <TextInput
                  value={project.name}
                  onChange={event => setProject({ name: event.target.value })}
                  placeholder="my-alemonjs-bot"
                />
              </label>
              {saveLocation}
            </div>
          </>
        )
      case 2:
        return choices(
          '项目语言',
          [['js', 'JavaScript'], ['ts', 'TypeScript']],
          'language'
        )
      case 3:
        return choices(
          '代码检查',
          [['yes', '安装 ESLint'], ['no', '跳过 ESLint']],
          'eslint'
        )
      case 4:
        return choices(
          '版本管理',
          [['yes', '初始化 Git 仓库'], ['no', '跳过 Git']],
          'git'
        )
      case 5:
        return choices(
          '运行方式',
          [['yes', 'PM2 后台运行'], ['no', '前台运行']],
          'pm2'
        )
      case 6:
        return useBun ? (
          <>
            <h1>包管理器 · Bun</h1>
          </>
        ) : (
          choices(
            '选择包管理器',
            [['yarn', 'Yarn'], ['npm', 'npm'], ['pnpm', 'pnpm（需预装）']],
            'manager'
          )
        )
      case 7:
        return (
          <>
            <h1>选择扩展包（可选）</h1>
            <div className="my-5 grid gap-3">
              <OfficialExtensionChoices
                label="项目扩展"
                selected={capabilities}
                onSelect={resource => toggleCapability(resource.id)}
              />
            </div>
          </>
        )
      case 8:
        return (
          <>
            <h1>需要做图片功能吗？</h1>
            <div className="grid gap-2.5 my-5">
              {[
                ['none', '不需要', '生成文字、按钮和普通消息模板。'],
                [
                  'html',
                  '纯 HTML',
                  '保留文本帮助模板，后续可按需加入 HTML 渲染方案。'
                ],
                [
                  'react',
                  'React / JSX',
                  '安装 jsxp，并生成可拆分组件的图片模板。'
                ]
              ].map(([value, label, note]) => (
                <button
                  className={
                    config.image === value ? 'choice selected' : 'choice'
                  }
                  key={value}
                  aria-pressed={config.image === value}
                  onClick={() => choose('image', value)}
                >
                  <strong>{label}</strong>
                  <small>{note}</small>
                </button>
              ))}
            </div>
          </>
        )
      case 9:
        return config.image === 'react' ? (
          choices(
            '图片样式',
            [['css', '原生 CSS'], ['tailwind', 'Tailwind CSS'], ['sass', 'Sass / SCSS'], ['less', 'Less']],
            'style'
          )
        ) : (
          <>
            <h1>当前模板无需样式工具</h1>
          </>
        )
      case 10:
        return (
          <>
            <h1>AlemonJS 开发技能</h1>
            <div className="grid gap-2.5 my-5">
              <button
                className={
                  config.skills === 'yes' ? 'choice selected' : 'choice'
                }
                aria-pressed={config.skills === 'yes'}
                onClick={() => choose('skills', 'yes')}
              >
                <strong>下载 alemonjs-dev-skill</strong>
              </button>
              <button
                className={
                  config.skills === 'no' ? 'choice selected' : 'choice'
                }
                aria-pressed={config.skills === 'no'}
                onClick={() => choose('skills', 'no')}
              >
                <strong>跳过下载</strong>
              </button>
            </div>
            <a
              className="download-link"
              href="https://github.com/lemonade-lab/alemonjs-dev-skill"
              target="_blank"
              rel="noreferrer"
            >
              查看开发技能说明
            </a>
          </>
        )
      case 11:
        return (
          <>
            <h1>
              {creation?.status === 'ready' ? '项目已创建' : '确认创建项目'}
            </h1>
            {creation?.status === 'ready' ? (
              <>
                <p>{creation.path}</p>
                {creation.path && (
                  <a
                    className="primary-button"
                    href={`/dashboard/robot?root=${encodeURIComponent(creation.path)}`}
                  >
                    打开机器人
                  </a>
                )}
              </>
            ) : (
              <div className="config-summary">
                <span>
                  位置：
                  {locationText}
                </span>
                <span>
                  语言：{config.language === 'ts' ? 'TypeScript' : 'JavaScript'}
                </span>
                <span>
                  包管理器：
                  {useBun
                    ? 'Bun'
                    : config.manager === 'bun'
                      ? 'Yarn'
                      : config.manager}
                </span>
                <span>
                  开发能力包：
                  {capabilities.length
                    ? capabilities
                        .map(
                          item =>
                            officialExtensions?.data.find(
                              resource => resource.id === item
                            )?.name ??
                            capabilityLabels[item] ??
                            item
                        )
                        .join('、')
                    : '仅基础框架'}
                </span>
                <span>
                  图片模板：
                  {config.image === 'react'
                    ? `React / JSX · ${config.style}`
                    : config.image === 'html'
                      ? '纯 HTML'
                      : '不生成'}
                </span>
                <span>
                  代码小助手：{config.eslint === 'yes' ? '启用' : '不启用'}
                </span>
                <span>
                  项目存档：{config.git === 'yes' ? '初始化 Git' : '跳过'}
                </span>
                <span>
                  后台运行：{config.pm2 === 'yes' ? '使用 PM2' : '不使用'}
                </span>
                <span>
                  开发技能：{config.skills === 'yes' ? '下载' : '不下载'}
                </span>
              </div>
            )}
            <InstallProgress creation={creation} />
          </>
        )
      default:
        return null
    }
  }
  const installerPage = () => {
    if (flowStep === 0) return environmentPage(true)
    if (flowStep === 1)
      return (
        <>
          <h1>机器人名称和位置</h1>
          <div className="project-fields">
            <label>
              机器人名称
              <TextInput
                value={project.name}
                onChange={event => setProject({ name: event.target.value })}
                placeholder="my-alemonjs-bot"
              />
            </label>
            {saveLocation}
          </div>
        </>
      )
    if (flowStep === 2)
      return (
        <>
          <h1>选择扩展包（可选）</h1>
          <div className="my-5 grid gap-3">
            <OfficialExtensionChoices
              label="机器人扩展"
              selected={installExtensions}
              onSelect={({ id }) =>
                setInstallExtensions(current =>
                  current.includes(id)
                    ? current.filter(item => item !== id)
                    : [...current, id]
                )
              }
            />
          </div>
        </>
      )
    return (
      <>
        <h1>
          {creation?.status === 'ready' ? '机器人已安装' : '确认安装机器人'}
        </h1>
        {creation?.status === 'ready' ? (
          <>
            <p>安装位置：{creation.path}</p>
            {creation.path && (
              <a
                className="primary-button"
                href={`/dashboard/robot?root=${encodeURIComponent(creation.path)}`}
              >
                打开机器人
              </a>
            )}
          </>
        ) : (
          <>

            <div className="config-summary">
              <span>
                位置：
                {locationText}
              </span>
              <span>运行时：{useBun ? 'Bun' : 'Node.js'}</span>
              <span>依赖安装：{useBun ? 'Bun' : 'Yarn'}</span>
              <span>JavaScript · Git</span>
              <span>
                扩展包：
                {installExtensions.length
                  ? installExtensions
                      .map(
                        id =>
                          officialExtensions?.data.find(item => item.id === id)
                            ?.name ?? id
                      )
                      .join('、')
                  : '未选择'}
              </span>
            </div>
          </>
        )}
        <InstallProgress creation={creation} />
      </>
    )
  }
  const webPage = () => {
    if (flowStep === 0)
      return (
        <>
          <h1>选择部署方式</h1>
          <div className="grid gap-2.5 my-5">
            <button
              aria-pressed={webEdition === 'clean'}
              className={webEdition === 'clean' ? 'choice selected' : 'choice'}
              onClick={() => {
                setWebEdition('clean')
                automaticCheck.current = null
              }}
            >
              <strong>下载独立程序</strong>
            </button>
            <button
              aria-pressed={webEdition === 'docker'}
              className={webEdition === 'docker' ? 'choice selected' : 'choice'}
              onClick={() => {
                setWebEdition('docker')
                automaticCheck.current = null
              }}
            >
              <strong>使用 Docker Compose 部署</strong>
            </button>
          </div>
        </>
      )
    if (flowStep === 1) return environmentPage()
    if (webEdition === 'clean' && flowStep === 2)
      return (
        <>
          <h1>选择下载源</h1>
          <div className="grid gap-2.5 my-5">
            {goal?.mirrors?.map(mirror => (
              <button
                className={
                  selectedMirror?.url === mirror.url
                    ? 'choice selected'
                    : 'choice'
                }
                key={mirror.url}
                onClick={() => {
                  setSelectedMirror(mirror)
                  setSelectedAssetURL(null)
                }}
              >
                <strong>{mirror.name}</strong>
                <small>
                  {mirror.name === 'GitHub 官方'
                    ? '从 GitHub 官方下载'
                    : mirror.name.includes('推荐')
                      ? '推荐的快捷下载入口'
                      : '下载速度可能更快'}
                </small>
              </button>
            ))}
          </div>
        </>
      )
    if (webEdition === 'clean' && flowStep === 3)
      return (
        <>
          <h1>选择版本</h1>
          {releasePicker()}
        </>
      )
    if (webEdition === 'clean' && flowStep === 4) return assetPicker()
    return (
      <>
        <h1>Docker Compose 快速启动</h1>
      </>
    )
  }
  const buildPage = () => {
    if (flowStep === 0)
      return (
        <>
          <h1>选择构建方式</h1>
          <div className="grid gap-2.5 my-5">
            <button
              aria-pressed={buildMode === 'npm'}
              className={buildMode === 'npm' ? 'choice selected' : 'choice'}
              onClick={() => {
                setBuildMode('npm')
                automaticCheck.current = null
              }}
            >
              <strong>NPM 构建</strong>
            </button>
            <button
              aria-pressed={buildMode === 'git'}
              className={buildMode === 'git' ? 'choice selected' : 'choice'}
              onClick={() => {
                setBuildMode('git')
                automaticCheck.current = null
              }}
            >
              <strong>Git 化构建</strong>
            </button>
          </div>
        </>
      )
    if (flowStep === 1) return environmentPage()
    return (
      <>
        <h1>{buildMode === 'git' ? 'Git 化构建' : 'NPM 构建'}</h1>
        <p>
          {buildMode === 'git'
            ? '构建产物将按标准整理至 release 分支，并创建对应版本标签。'
            : '将构建应用并生成可分发产物。'}
        </p>
      </>
    )
  }
  const downloadPage = () => {
    if (goal?.id === 'mobile')
      return (
        <>
          <h1>下载 Android 安装包</h1>
          {browserDownloadNotice && (
            <DownloadProgress
              handoff
              className="mt-4"
              label="已开始浏览器下载"
              detail={browserDownloadNotice}
            />
          )}
        </>
      )
    if (flowStep === 0)
      return (
        <>
          <h1>选择下载源</h1>
          <div className="grid gap-2.5 my-5">
            {goal?.mirrors?.map(mirror => (
              <button
                className={
                  selectedMirror?.url === mirror.url
                    ? 'choice selected'
                    : 'choice'
                }
                key={mirror.url}
                onClick={() => {
                  setSelectedMirror(mirror)
                  setSelectedAssetURL(null)
                }}
              >
                <strong>{mirror.name}</strong>
                <small>
                  {mirror.name === 'GitHub 官方'
                    ? '从 GitHub 官方下载'
                    : mirror.name.includes('推荐')
                      ? '推荐的快捷下载入口'
                      : '下载速度可能更快'}
                </small>
              </button>
            ))}
          </div>
        </>
      )
    if (flowStep === 1)
      return (
        <>
          <h1>选择下载版本</h1>
          {releasePicker()}
          <p className="selected-download">
            下载源：{selectedMirror?.name ?? '尚未选择'}
          </p>
        </>
      )
    return assetPicker()
  }
  const selectPurpose = (id: string) => {
    automaticCheck.current = null
    setSelectedMirror(null)
    setSelectedAssetURL(null)
    onSelect(id)
  }
  const goBack = () => {
    if (step === 1) {
      onSelect(null)
      setStep(0)
      return
    }
    back()
  }
  const resetPurpose = () => {
    onSelect(null)
    setStep(0)
  }
  registerBack(step > 0 ? goBack : () => {})
  const officialIDs = new Set(
    officialExtensions?.data.map(resource => resource.id) ?? []
  )
  const isLegacyCapability = (id: string) =>
    !officialIDs.has(id) &&
    Object.prototype.hasOwnProperty.call(capabilityLabels, id)
  const createConfig = (): ProjectConfig =>
    isInstaller
      ? {
          template: 'bot',
          name: project.name,
          destinationMode: project.destinationMode,
          destination: project.destination,
          language: 'js',
          runtime: projectRuntime,
          packageManager: useBun ? 'bun' : 'yarn',
          eslint: false,
          initializeGit: true,
          usePM2: false,
          imageMode: 'none',
          styleMode: 'css',
          downloadSkills: false,
          developmentPackages: [],
          resourceIDs: installExtensions
        }
      : {
          template: 'dev',
          name: project.name,
          destinationMode: project.destinationMode,
          destination: project.destination,
          language: config.language,
          runtime: projectRuntime,
          packageManager: useBun
            ? 'bun'
            : config.manager === 'bun'
              ? 'yarn'
              : config.manager,
          eslint: config.eslint === 'yes',
          initializeGit: config.git === 'yes',
          usePM2: config.pm2 === 'yes',
          imageMode: config.image,
          styleMode: config.image === 'react' ? config.style : 'css',
          downloadSkills: config.skills === 'yes',
          developmentPackages: capabilities.filter(item =>
            isLegacyCapability(item)
          ),
          resourceIDs: capabilities.filter(item => !isLegacyCapability(item))
        }
  const isDownloadFlow = goal?.id === 'mobile'
  const isWeb = goal?.id === 'web'
  const isBuild = goal?.id === 'build'
  function stepAction(): {
    label: string
    disabled?: boolean
    onClick?: () => void
    href?: string
  } | null {
    if (!goal || step === 0) return null
    const continueAction = (disabled = false) => ({
      label: '下一步',
      disabled,
      onClick: next
    })
    if (isEnvironmentStep) {
      return continueAction(
        checking || failedEnvironment || !environmentReport?.ready
      )
    }
    if (isInstaller || isDeveloper) {
      if (isInstaller && flowStep === 2 && !installExtensions.length)
        return { label: '跳过扩展包', disabled: false, onClick: next }
      const confirmationStep = isInstaller ? 3 : 11
      if (flowStep < confirmationStep) return continueAction()
      if (flowStep !== confirmationStep || creation?.status === 'ready')
        return null
      return {
        label: !creating && ((creation?.resume && creation.configKey === JSON.stringify(createConfig())) || installRetry(JSON.stringify(createConfig())))
          ? '继续安装'
          : isInstaller
          ? creating
            ? '正在安装…'
            : '确认安装'
          : creating
            ? '正在创建…'
            : '确认创建',
        disabled: creating,
        onClick: () => onCreate(createConfig())
      }
    }
    if (isWeb) {
      if (flowStep === 0) return continueAction(!webEdition)
      if (flowStep === 2 && webEdition === 'docker')
        return { label: '生成配置并启动 Docker', disabled: true }
      if (webEdition !== 'clean') return null
      if (flowStep === 2) return continueAction(!selectedMirror)
      if (flowStep === 3) return continueAction(!releaseURL)
      if (flowStep === 4) {
        const href = selectedAssetURL
          ? mirrorURL(selectedMirror, selectedAssetURL)
          : ''
        return { label: '下载安装包', href, disabled: !href }
      }
      return null
    }
    if (isBuild) {
      if (flowStep === 0) return continueAction(!buildMode)
      return flowStep === 2 ? { label: '开始构建', disabled: true } : null
    }
    if (isDownloadFlow) {
      return {
        label: '下载 Android APK',
        href: goal.downloadUrl,
        disabled: !goal.downloadUrl
      }
    }
    return step < totalSteps.length - 1 ? continueAction() : null
  }

  const action = stepAction()
  const purposeOptions = [
    ['deploy', '部署机器人'],
    ['develop', '创建开发项目'],
    ['manage', '管理已有机器人']
  ]
  return (
    <section className="wizard">
      <GuideFlowNavigation
        target={stepsTarget}
        title={goal?.title ?? '引导流程'}
        steps={totalSteps}
        currentStep={step}
        onBack={onBack}
        onSelect={index => {
          onStepSelect()
          if (index === 0) resetPurpose()
          else setFlowStep(index)
        }}
      />
      <GuideProgress
        target={progressTarget}
        text={
          goal
            ? `第 ${step + 1} / ${totalSteps.length} 步 · ${totalSteps[step]}`
            : '选择操作'
        }
      />
      <section
        className={
          isEnvironmentStep
            ? 'wizard-page wizard-flow-page guide-environment-page'
            : 'wizard-page wizard-flow-page'
        }
      >
        <div ref={stepViewport} className="wizard-scroll">
          <div className="wizard-content">
            {!goal || step === 0 ? (
              <div className="guide-question guide-choice-screen mx-auto max-w-140 text-center">
                <p className="guide-choice-eyebrow">ALemonX</p>
                <h1>开始使用 ALemonX</h1>
                <div className="question-options" role="list">
                  {loading ? (
                    <p>正在准备选项…</p>
                  ) : (
                    purposeOptions.map(([id, title]) => (
                      <button
                        type="button"
                        className="guide-choice-card"
                        key={id}
                        aria-label={title}
                        onClick={() =>
                          id === 'deploy'
                            ? navigate('/guide/group/deploy')
                            : selectPurpose(id)
                        }
                      >
                        <i>{icons[id] ?? '·'}</i>
                        <span>
                          <strong>{title}</strong>

                        </span>
                        <b aria-hidden="true">→</b>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : isInstaller ? (
              installerPage()
            ) : isDeveloper ? (
              developerPage()
            ) : isWeb ? (
              webPage()
            ) : isBuild ? (
              buildPage()
            ) : isDownloadFlow ? (
              downloadPage()
            ) : (
              <>
                <h1>{totalSteps[step]}</h1>
                <p>{goal.description}</p>
              </>
            )}{' '}
          </div>
        </div>
        {action && (
          <footer className="wizard-actions">
            {action.href ? (
              <a
                className="next-button"
                href={action.href}
                target="_blank"
                rel="noreferrer"
                onClick={() =>
                  setBrowserDownloadNotice(
                    '已开始浏览器下载'
                  )
                }
              >
                {action.label}
              </a>
            ) : (
              <button
                type="button"
                className="next-button"
                disabled={action.disabled}
                onClick={action.onClick}
              >
                {action.label}
              </button>
            )}
          </footer>
        )}
      </section>
    </section>
  )
}
