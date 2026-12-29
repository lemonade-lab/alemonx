import { lazy, type ComponentProps } from 'react'
import { DeferredPanel } from '../../components/DeferredPanel'
const DirectoryPickerContent = lazy(() =>
  import('../../components/DirectoryPicker').then(m => ({
    default: m.DirectoryPicker
  }))
)
export function DirectoryPicker(
  props: ComponentProps<typeof DirectoryPickerContent>
) {
  if (!props.open) return null
  return (
    <DeferredPanel label="选择目录">
      <DirectoryPickerContent {...props} />
    </DeferredPanel>
  )
}
const GitCloneDialogContent = lazy(() =>
  import('../../components/GitCloneDialog').then(m => ({
    default: m.GitCloneDialog
  }))
)
export function GitCloneDialog(
  props: ComponentProps<typeof GitCloneDialogContent>
) {
  if (!props.open) return null
  return (
    <DeferredPanel label="克隆项目">
      <GitCloneDialogContent {...props} />
    </DeferredPanel>
  )
}
const PM2ProcessesPanelContent = lazy(() =>
  import('../../components/PM2ProcessesPanel').then(m => ({
    default: m.PM2ProcessesPanel
  }))
)
export function PM2ProcessesPanel(
  props: ComponentProps<typeof PM2ProcessesPanelContent>
) {
  if (!props.open) return null
  return (
    <DeferredPanel label="进程管理">
      <PM2ProcessesPanelContent {...props} />
    </DeferredPanel>
  )
}
const RobotGitControlContent = lazy(() =>
  import('../../components/RobotGitControl').then(m => ({
    default: m.RobotGitControl
  }))
)
export function RobotGitControl(
  props: ComponentProps<typeof RobotGitControlContent>
) {
  return (
    <DeferredPanel label="Git">
      <RobotGitControlContent {...props} />
    </DeferredPanel>
  )
}
const EnvironmentFixDialogContent = lazy(() =>
  import('../../components/EnvironmentFixDialog').then(m => ({
    default: m.EnvironmentFixDialog
  }))
)
export function EnvironmentFixDialog(
  props: ComponentProps<typeof EnvironmentFixDialogContent>
) {
  return (
    <DeferredPanel label="环境修复">
      <EnvironmentFixDialogContent {...props} />
    </DeferredPanel>
  )
}
const RobotConfigFormContent = lazy(() =>
  import('../../components/RobotConfigForm').then(m => ({
    default: m.RobotConfigForm
  }))
)
export function RobotConfigForm(
  props: ComponentProps<typeof RobotConfigFormContent>
) {
  return (
    <DeferredPanel label="机器人配置">
      <RobotConfigFormContent {...props} />
    </DeferredPanel>
  )
}
const NpmrcConfigFormContent = lazy(() =>
  import('../../components/NpmrcConfigForm').then(m => ({
    default: m.NpmrcConfigForm
  }))
)
export function NpmrcConfigForm(
  props: ComponentProps<typeof NpmrcConfigFormContent>
) {
  return (
    <DeferredPanel label="NPM配置">
      <NpmrcConfigFormContent {...props} />
    </DeferredPanel>
  )
}
const EnvConfigFormContent = lazy(() =>
  import('../../components/EnvConfigForm').then(m => ({
    default: m.EnvConfigForm
  }))
)
export function EnvConfigForm(
  props: ComponentProps<typeof EnvConfigFormContent>
) {
  return (
    <DeferredPanel label="环境变量">
      <EnvConfigFormContent {...props} />
    </DeferredPanel>
  )
}
const RuntimePanelContent = lazy(() =>
  import('../robot/RuntimePanel').then(m => ({ default: m.RuntimePanel }))
)
export function RuntimePanel(
  props: ComponentProps<typeof RuntimePanelContent>
) {
  return (
    <DeferredPanel label="运行状态">
      <RuntimePanelContent {...props} />
    </DeferredPanel>
  )
}
const AccountManagementPageContent = lazy(() =>
  import('../../components/AccountManagement').then(m => ({
    default: m.AccountManagementPage
  }))
)
export function AccountManagementPage() {
  return (
    <DeferredPanel label="账号管理">
      <AccountManagementPageContent />
    </DeferredPanel>
  )
}
const OperationTasksPageContent = lazy(() =>
  import('../../components/OperationTasksPage').then(m => ({
    default: m.OperationTasksPage
  }))
)
export function OperationTasksPage(
  props: ComponentProps<typeof OperationTasksPageContent>
) {
  return (
    <DeferredPanel label="操作任务">
      <OperationTasksPageContent {...props} />
    </DeferredPanel>
  )
}
const EnvironmentPageContent = lazy(() =>
  import('../../components/EnvironmentPage').then(m => ({
    default: m.EnvironmentPage
  }))
)
export function EnvironmentPage(
  props: ComponentProps<typeof EnvironmentPageContent>
) {
  return (
    <DeferredPanel label="环境">
      <EnvironmentPageContent {...props} />
    </DeferredPanel>
  )
}
const SetupPluginCenterContent = lazy(() =>
  import('../../components/SetupPluginCenter').then(m => ({
    default: m.SetupPluginCenter
  }))
)
export function SetupPluginCenter(
  props: ComponentProps<typeof SetupPluginCenterContent>
) {
  return (
    <DeferredPanel label="插件">
      <SetupPluginCenterContent {...props} />
    </DeferredPanel>
  )
}
const FlowViewContent = lazy(() =>
  import('../guide/FlowView').then(m => ({ default: m.FlowView }))
)
export function FlowView(props: ComponentProps<typeof FlowViewContent>) {
  return (
    <DeferredPanel label="引导">
      <FlowViewContent {...props} />
    </DeferredPanel>
  )
}
const NativeRobotWindowContent = lazy(() =>
  import('./NativeRobotWindow').then(m => ({ default: m.NativeRobotWindow }))
)
export function NativeRobotWindow(
  props: ComponentProps<typeof NativeRobotWindowContent>
) {
  return (
    <DeferredPanel label="机器人工具">
      <NativeRobotWindowContent {...props} />
    </DeferredPanel>
  )
}
const MiniBrowserWindowContent = lazy(() =>
  import('../../components/MiniBrowserWindow').then(m => ({
    default: m.MiniBrowserWindow
  }))
)
export function MiniBrowserWindow(
  props: ComponentProps<typeof MiniBrowserWindowContent>
) {
  return (
    <DeferredPanel label="浏览器">
      <MiniBrowserWindowContent {...props} />
    </DeferredPanel>
  )
}
const ProjectExtensionConfigsPanelContent = lazy(() =>
  import('../../components/ProjectExtensionConfigsPanel').then(m => ({
    default: m.ProjectExtensionConfigsPanel
  }))
)
export function ProjectExtensionConfigsPanel(
  props: ComponentProps<typeof ProjectExtensionConfigsPanelContent>
) {
  return (
    <DeferredPanel label="扩展配置">
      <ProjectExtensionConfigsPanelContent {...props} />
    </DeferredPanel>
  )
}
