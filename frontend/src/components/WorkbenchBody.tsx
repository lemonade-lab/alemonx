import {
  DirectoryPicker,
  GitCloneDialog,
  RobotGitControl
} from '../features/workbench/DeferredTools'
import { TextInput } from './ui/fields'
import { invalidate } from '../store/queryClient'
import { RefreshButton } from './RefreshButton'
import { WorkbenchTerminalSplitter } from './WorkbenchTerminalSplitter'
import { WorkbenchAuxiliaryStart } from './WorkbenchAuxiliaryStart'
import { WorkbenchToolRail } from './WorkbenchToolRail'
import { RobotWorkspaceSplitter } from './RobotWorkspaceSplitter'
import { lazy, Suspense } from 'react'
import cn from 'classnames'
import { Folder, GitBranch, Plus, X } from './icons'
import { Button } from './Button'
import { ErrorNotice } from './ErrorNotice'
import { bridge } from './nativeWindow'
import { WorkbenchHeader } from './WorkbenchHeader'
import { ConfirmDialog } from './ConfirmDialog'
import { Modal } from './Modal'
import { DeferredPanel } from './DeferredPanel'
import { ProjectRail } from './ProjectRail'
import { useWorkbenchSession } from '../features/workbench/useWorkbenchSession'
import { useWorkbenchTools } from '../features/workbench/useWorkbenchTools'
import { useRobotActions } from '../features/robot/useRobotActions'
import { useRobotOperations } from '../features/robot/useRobotOperations'
import { useWorkbenchContent } from '../features/workbench/useWorkbenchContent'
import { backpackDirectory } from '../lib/robotPaths'
import { TerminalPanel } from '../features/workbench/WorkbenchPanels'
import { type Props } from '../features/workbench/workbenchHelpers'

const auxiliaryToolTabs = [
  { id: 'directory', label: '目录', icon: Folder },
  { id: 'git', label: 'Git 管理', icon: GitBranch }
] as const
const DSHWorkspace = lazy(() =>
  import('./DSHWorkspace').then(module => ({ default: module.DSHWorkspace }))
)
const ResourceExplorer = lazy(() =>
  import('./explorer/ResourceExplorer').then(module => ({
    default: module.ResourceExplorer
  }))
)

export function WorkbenchBody({
  error,
  guide,
  onOpenSettings,
  onClearError,
  workbenchSession,
  robotActions,
  workbenchTools,
  workbenchContent,
  robotOperations
}: Pick<Props, 'error' | 'guide' | 'onOpenSettings' | 'onClearError'> & {
  workbenchSession: ReturnType<typeof useWorkbenchSession>
} & { robotActions: ReturnType<typeof useRobotActions> } & {
  workbenchTools: ReturnType<typeof useWorkbenchTools>
} & { workbenchContent: ReturnType<typeof useWorkbenchContent> } & {
  robotOperations: ReturnType<typeof useRobotOperations>
}) {
  const {
    pendingBackpackRemoval,
    busy,
    setPendingBackpackRemoval,
    root,
    refetchPackages,
    pendingProjectRemoval,
    projects,
    setPendingProjectRemoval,
    appPortDialog,
    appPortValue,
    setAppPortValue,
    setAppPortDialog,
    appPortBusy,
    testPortDialog,
    testPortValue,
    setTestPortValue,
    setTestPortDialog,
    testPortBusy,
    livePortDialog,
    livePortValue,
    setLivePortValue,
    setLivePortDialog,
    livePortBusy,
    directoryPickerOpen,
    setDirectoryPickerOpen,
    gitDestinationPickerOpen,
    setGitDestinationPickerOpen,
    setGitDestination,
    gitCloneOpen,
    gitCloneMode,
    gitDestination,
    cloneProgress,
    cloneStatus,
    setGitCloneOpen,
    systemWindowFeature,
    systemWindows,
    workbenchView,
    mobilePanel,
    setMobilePanel,
    guideActive,
    explorerActive,
    setGuideStepsTarget,
    setDirectoryTarget,
    activeProjectID,
    openRobotClone,
    setAIOpen,
    setExplorerOpen,
    setExplorerFileRequest,
    openProject,
    setSystemFeature,
    robotMenuInHeader,
    robotNavigationHidden,
    terminalVisible,
    auxiliaryVisible,
    auxiliaryEnabled,
    auxiliaryTab,
    setAuxiliaryTab,
    openedAuxiliaryTools,
    setTerminalToolbarTarget,
    openAuxiliaryTerminal,
    activeProject,
    terminalRoot,
    terminalPanel,
    terminalOpen,
    terminalToolbarTarget,
    setTerminalOpen,
    setTerminalRoot,
    setAuxiliaryDirectoryTarget,
    gitProject,
    setGitProjectSelection,
    isTablet,
    gitDiffTarget,
    fileTabsTarget,
    contentColumn,
    guideStepsTarget,
    guideProgressTarget,
    aiOpen,
    dshTarget,
    robotScope,
    dshRobotRoots,
    explorerMounted,
    directoryTarget,
    auxiliaryDirectoryTarget,
    isCompact,
    explorerFileRequest,
    setGitDiffTarget,
    robotListError,
    retryRobotList
  } = workbenchSession
  const { confirmAppPort, confirmTestPort, confirmLivePort } = robotActions
  const { openAI, openExplorer, openAuxiliaryTool, syncEditedRobotFile } =
    workbenchTools
  const {
    inlineCaption,
    railWindows,
    systemTools,
    pluginTools,
    showWorkbenchHome,
    workbarCollapsed,
    renderRobotControls,
    contentHeader,
    workspace
  } = workbenchContent
  const {
    api,
    confirmRemoveProject,
    addSelectedDirectories,
    cloneBackpackPackage,
    cloneRobotRepository,
    pinProject,
    reorderProject,
    chooseDirectories,
    removeProject
  } = robotOperations
  return (
    <main className="guide-shell">
      <section
        className="guide-window dashboard-window"
        data-window-container="workbench"
      >
        {bridge && !inlineCaption && <WorkbenchHeader />}
        <ConfirmDialog
          open={Boolean(pendingBackpackRemoval)}
          title="从背包移除插件"
          subtitle="这会删除当前机器人 packages 目录中的本地插件文件。"
          message={`确定移除 ${pendingBackpackRemoval} 吗？此操作不会删除机器人主项目，但该插件需要重新安装后才能使用。`}
          confirmLabel="移除插件"
          destructive
          busy={busy}
          onCancel={() => setPendingBackpackRemoval('')}
          onConfirm={() => {
            const packageName = pendingBackpackRemoval
            if (!packageName) return
            // Close immediately: the removal runs asynchronously and the
            // task poll may outlive the dialog, leaving it stuck open after
            // the plugin is already gone.
            setPendingBackpackRemoval('')
            void (async () => {
              await api('POST', {
                root,
                action: 'remove-local-package',
                package: packageName
              })
              void refetchPackages()
              invalidate([
                { type: 'LocalPackages', id: root },
                { type: 'PackageConfig', id: root }
              ])
            })()
          }}
        />
        <ConfirmDialog
          open={Boolean(pendingProjectRemoval)}
          title="移除项目"
          subtitle="仅从管理列表中移除，不会删除磁盘上的项目文件。"
          message={`确定将「${pendingProjectRemoval ? (projects.find(p => p.id === pendingProjectRemoval)?.name ?? pendingProjectRemoval) : ''}」从机器人目录移除吗？其磁盘文件保持不变，可随时重新添加。`}
          confirmLabel="移除"
          destructive
          onCancel={() => setPendingProjectRemoval(null)}
          onConfirm={confirmRemoveProject}
        />
        <Modal
          open={appPortDialog}
          ariaLabel="设置应用端口"
          // 不点遮罩关闭：端口输入框聚焦/输入时若 backdrop 收到 mousedown 会把
          // 弹窗误关。用户应通过取消或保存来关闭。
        >
          <form
            className="modal-surface grid w-full max-w-sm gap-4"
            onSubmit={event => {
              event.preventDefault()
              void confirmAppPort()
            }}
            onMouseDown={event => event.stopPropagation()}
          >
            <header className="grid gap-1">
              <strong className="text-sm text-ink-950">配置应用端口</strong>
            </header>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              应用端口（1-65535）
              <TextInput
                className="h-10 rounded-md border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={appPortValue}
                onChange={event => {
                  setAppPortValue(event.target.value)
                }}
                type="number"
                min={1}
                max={65535}
                autoFocus
              />
            </label>
            <footer className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="inherit"
                type="button"

                onClick={() => setAppPortDialog(false)}
                disabled={appPortBusy}
              >
                取消
              </Button>
              <button className="primary-button" disabled={appPortBusy}>
                {appPortBusy ? '保存中…' : '启动应用'}
              </button>
            </footer>
          </form>
        </Modal>
        <Modal open={testPortDialog} ariaLabel="设置服务端口">
          <form
            className="modal-surface grid w-full max-w-sm gap-4"
            onSubmit={event => {
              event.preventDefault()
              void confirmTestPort()
            }}
            onMouseDown={event => event.stopPropagation()}
          >
            <header className="grid gap-1">
              <strong className="text-sm text-ink-950">配置服务端口</strong>
              <span className="text-xs text-slate-500">
                用于当前机器人的测试台（testone）。
              </span>
            </header>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              服务端口（1-65535）
              <TextInput
                className="h-10 rounded-md border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={testPortValue}
                onChange={event => setTestPortValue(event.target.value)}
                type="number"
                min={1}
                max={65535}
                autoFocus
              />
            </label>
            <footer className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="inherit"
                type="button"

                onClick={() => setTestPortDialog(false)}
                disabled={testPortBusy}
              >
                取消
              </Button>
              <button className="primary-button" disabled={testPortBusy}>
                {testPortBusy ? '保存中…' : '启动测试'}
              </button>
            </footer>
          </form>
        </Modal>
        <Modal open={livePortDialog} ariaLabel="配置在线聊天端口">
          <form
            className="modal-surface grid w-full max-w-sm gap-4"
            onSubmit={event => {
              event.preventDefault()
              void confirmLivePort()
            }}
            onMouseDown={event => event.stopPropagation()}
          >
            <header className="grid gap-1">
              <strong className="text-sm text-ink-950">
                配置 CBP 服务端口
              </strong>
              <span className="text-xs leading-5 text-slate-500">
                在线聊天通过 AlemonJS 已登录机器人的 CBP
                连接通信。保存后将打开登录并启动弹窗。
              </span>
            </header>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              CBP 服务端口（1-65535）
              <TextInput
                className="h-10 rounded-md border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={livePortValue}
                onChange={event => setLivePortValue(event.target.value)}
                type="number"
                min={1}
                max={65535}
                autoFocus
              />
            </label>
            <footer className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="inherit"
                type="button"

                onClick={() => setLivePortDialog(false)}
                disabled={livePortBusy}
              >
                取消
              </Button>
              <button className="primary-button" disabled={livePortBusy}>
                {livePortBusy ? '保存中…' : '继续登录'}
              </button>
            </footer>
          </form>
        </Modal>
        <DirectoryPicker
          open={directoryPickerOpen}
          onClose={() => setDirectoryPickerOpen(false)}
          onSelect={paths => void addSelectedDirectories(paths)}
        />
        <DirectoryPicker
          open={gitDestinationPickerOpen}
          multiple={false}
          priority
          onClose={() => setGitDestinationPickerOpen(false)}
          onSelect={paths => {
            setGitDestination(paths[0] ?? '')
            setGitDestinationPickerOpen(false)
          }}
        />
        <GitCloneDialog
          open={gitCloneOpen}
          mode={gitCloneMode}
          root={root}
          destination={
            gitCloneMode === 'package'
              ? backpackDirectory(root)
              : gitDestination
          }
          busy={busy}
          progress={cloneProgress}
          status={cloneStatus}
          onClose={() => setGitCloneOpen(false)}
          onChooseDestination={() => setGitDestinationPickerOpen(true)}
          onConfirm={
            gitCloneMode === 'package'
              ? cloneBackpackPackage
              : cloneRobotRepository
          }
        />
        <div className="flex min-h-0 flex-1">
          <WorkbenchToolRail
            windows={railWindows}
            systemTools={systemTools}
            pluginTools={pluginTools}
            activeSystemTool={
              systemWindowFeature &&
              !systemWindows[systemWindowFeature]?.minimized
                ? systemWindowFeature
                : null
            }
            activeView={workbenchView}
            onShowHome={showWorkbenchHome}
            onOpenDSH={openAI}
            onOpenExplorer={openExplorer}
            onOpenSettings={() => onOpenSettings()}
          />
          <RobotWorkspaceSplitter
            mobilePanel={mobilePanel}
            onCloseMobilePanel={() => setMobilePanel(null)}
            listHidden={workbarCollapsed || workbenchView === 'dsh'}
            listTitle={
              guideActive ? '引导流程' : explorerActive ? '文件目录' : undefined
            }
            list={
              guideActive ? (
                <div
                  ref={setGuideStepsTarget}
                  className="flex min-h-0 min-w-0 flex-1 bg-(--theme-surface-raised)"
                />
              ) : explorerActive ? (
                <div
                  ref={setDirectoryTarget}
                  className="flex min-h-0 min-w-0 flex-1"
                />
              ) : (
                <ProjectRail
                  projects={projects}
                  activeID={activeProjectID}
                  onPinProject={pinProject}
                  onReorderProject={reorderProject}
                  onAdd={() => {
                    setMobilePanel(null)
                    chooseDirectories()
                  }}
                  onClone={() => {
                    setMobilePanel(null)
                    openRobotClone()
                  }}
                  onSelect={id => {
                    setMobilePanel(null)
                    setAIOpen(false)
                    setExplorerOpen(false)
                    setExplorerFileRequest(null)
                    openProject(id)
                    setSystemFeature(null)
                  }}
                  onOpenDSH={id => {
                    setMobilePanel(null)
                    setExplorerOpen(false)
                    setExplorerFileRequest(null)
                    openProject(id, true)
                  }}
                  onRemove={removeProject}
                />
              )
            }
            controls={
              !robotMenuInHeader && !robotNavigationHidden
                ? renderRobotControls()
                : null
            }
            renderContent={body => (
              <WorkbenchTerminalSplitter
                terminalOpen={terminalVisible || auxiliaryVisible}
                terminal={
                  <div className="@container/auxiliary flex min-h-0 min-w-0 flex-1 flex-col">
                    {auxiliaryEnabled && (
                      <header className="flex min-h-11 min-w-0 shrink-0 items-center gap-1 border-b border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2">
                        <button
                          type="button"
                          className={cn(
                            'flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-(--theme-surface-hover)',
                            auxiliaryTab === 'new' &&
                              'bg-(--theme-surface-active)'
                          )}
                          aria-label="新标签页"
                          aria-pressed={auxiliaryTab === 'new'}
                          title="新标签页"
                          onClick={() => setAuxiliaryTab('new')}
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          {auxiliaryTab === 'new' && '新标签页'}
                        </button>
                        {auxiliaryToolTabs
                          .filter(
                            tool =>
                              openedAuxiliaryTools.includes(tool.id) &&
                              (explorerActive
                                ? tool.id === 'git'
                                : tool.id === 'directory')
                          )
                          .map(({ id, label, icon: Icon }) => (
                            <button
                              key={id}
                              type="button"
                              className={cn(
                                'flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-(--theme-surface-hover)',
                                auxiliaryTab === id &&
                                  'bg-(--theme-surface-active)'
                              )}
                              aria-label={label}
                              aria-pressed={auxiliaryTab === id}
                              title={label}
                              onClick={() => setAuxiliaryTab(id)}
                            >
                              <Icon className="size-4" aria-hidden="true" />
                              <span className="sr-only @min-[320px]/auxiliary:not-sr-only">
                                {label}
                              </span>
                            </button>
                          ))}
                        <div
                          ref={setTerminalToolbarTarget}
                          className="flex min-w-0 flex-1 items-center gap-1"
                        />
                        <Button
                          variant="icon"
                          aria-label="关闭辅助面板"
                          title="关闭辅助面板"
                          onClick={() => setAuxiliaryTab(null)}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </Button>
                      </header>
                    )}
                    {auxiliaryVisible && auxiliaryTab === 'new' && (
                      <WorkbenchAuxiliaryStart
                        onOpenTerminal={openAuxiliaryTerminal}
                        onOpenGit={() => openAuxiliaryTool('git')}
                        onOpenDirectory={
                          explorerActive
                            ? undefined
                            : () => openAuxiliaryTool('directory')
                        }
                        hasProject={Boolean(activeProject)}
                      />
                    )}
                    {terminalRoot !== null && (
                      <DeferredPanel label="终端">
                        <TerminalPanel
                          key={terminalRoot}
                          ref={terminalPanel}
                          root={terminalRoot}
                          visible={terminalVisible}
                          toolbarTarget={
                            auxiliaryEnabled && terminalOpen
                              ? terminalToolbarTarget
                              : null
                          }
                          onActivate={
                            auxiliaryEnabled
                              ? () => setAuxiliaryTab('terminal')
                              : undefined
                          }
                          onClose={() => {
                            setTerminalOpen(false)
                            setTerminalRoot(null)
                            setAuxiliaryTab(current =>
                              current === 'terminal'
                                ? explorerActive &&
                                  openedAuxiliaryTools.includes('git')
                                  ? 'git'
                                  : 'new'
                                : current
                            )
                          }}
                        />
                      </DeferredPanel>
                    )}
                    {!explorerActive &&
                      openedAuxiliaryTools.includes('directory') && (
                        <div
                          ref={setAuxiliaryDirectoryTarget}
                          className="flex min-h-0 min-w-0 flex-1"
                          hidden={auxiliaryTab !== 'directory'}
                        />
                      )}
                    {explorerActive &&
                      gitProject &&
                      openedAuxiliaryTools.includes('git') && (
                        <div
                          className="flex min-h-0 min-w-0 flex-1"
                          hidden={auxiliaryTab !== 'git'}
                        >
                          <RobotGitControl
                            key={gitProject.path}
                            project={gitProject}
                            projects={projects}
                            onSelectProject={projectID =>
                              setGitProjectSelection({
                                workspaceID: activeProjectID,
                                projectID
                              })
                            }
                            onOpenFile={path =>
                              setExplorerFileRequest({
                                root: gitProject.path,
                                path
                              })
                            }
                            diffTarget={isTablet ? null : gitDiffTarget}
                            diffTabsTarget={isTablet ? null : fileTabsTarget}
                          />
                        </div>
                      )}
                  </div>
                }
              >
                <div
                  ref={contentColumn}
                  className="workbench-content-column relative flex min-h-0 min-w-0 flex-1 flex-col"
                >
                  {contentHeader}
                  <div
                    id="workbench-content"
                    role="group"
                    aria-label={guide ? '引导正文' : '工作台正文'}
                    tabIndex={-1}
                    className="workbench-content-body flex min-h-0 min-w-0 flex-1 focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    <div
                      className={cn(
                        'min-h-0 min-w-0 flex-1',
                        workbenchView === 'home' ? 'flex' : 'hidden'
                      )}
                    >
                      {body}
                    </div>
                    {guide?.renderContent(
                      guideStepsTarget,
                      guideProgressTarget,
                      () => setMobilePanel(null)
                    )}
                    {(aiOpen || dshTarget) && (
                      <div
                        className={cn(
                          'min-h-0 min-w-0 flex-1',
                          workbenchView !== 'dsh' && 'hidden'
                        )}
                      >
                        <DeferredPanel label="DSH">
                          <DSHWorkspace
                            key={JSON.stringify([robotScope, dshTarget])}
                            root={dshTarget}
                            robotRoots={dshRobotRoots}
                            visible={workbenchView === 'dsh'}
                          />
                        </DeferredPanel>
                      </div>
                    )}
                    {explorerMounted && (
                      <div
                        className={cn(
                          'relative min-h-0 min-w-0 flex-1',
                          workbenchView !== 'explorer' && 'hidden'
                        )}
                      >
                        <Suspense
                          fallback={
                            <p className="p-4 text-sm" role="status">
                              正在打开资源管理器…
                            </p>
                          }
                        >
                          <ResourceExplorer
                            key={robotScope}
                            projects={projects}
                            currentRoot={root}
                            directoryTarget={
                              explorerActive
                                ? directoryTarget
                                : auxiliaryDirectoryTarget
                            }
                            directoryInDrawer={explorerActive && isCompact}
                            currentProjectDirectoryOnly={!explorerActive}
                            fileTabsTarget={fileTabsTarget}
                            fileRequest={explorerFileRequest}
                            onConsumeFileRequest={() =>
                              setExplorerFileRequest(null)
                            }
                            onFileSaved={syncEditedRobotFile}
                            onOpenFile={() => {
                              setMobilePanel(null)
                              if (!explorerActive) openExplorer()
                              else if (isTablet) setAuxiliaryTab(null)
                            }}
                          />
                        </Suspense>
                        {explorerActive &&
                          auxiliaryTab === 'git' &&
                          !isTablet && (
                            <div
                              ref={setGitDiffTarget}
                              className="pointer-events-none absolute inset-0 z-10 [&>*]:pointer-events-auto"
                            />
                          )}
                      </div>
                    )}
                  </div>
                </div>
              </WorkbenchTerminalSplitter>
            )}
          >
            {workspace}
            {robotListError && (
              <div role="alert" className="p-3 text-sm">
                {robotListError}{' '}
                <RefreshButton label="重试读取" onClick={retryRobotList} />
              </div>
            )}
            {error && <ErrorNotice message={error} onClose={onClearError} />}
          </RobotWorkspaceSplitter>
        </div>
      </section>
    </main>
  )
}
