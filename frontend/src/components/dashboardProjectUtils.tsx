import { type ReactNode } from 'react'
import {
  type DashboardPage,
  type DashboardSection
} from '../lib/dashboardNavigation'
import {
  Archive,
  Bot,
  Gamepad2,
  Headphones,
  Link,
  MessageSquare,
  Package,
  Play,
  Send,
  Settings,
  type WorkbenchIcon
} from './icons'

export type Check = {
  id: string
  name: string
  status: 'ready' | 'missing' | 'warning' | 'outdated'
  detail: string
  suggestion: string
  optional?: boolean
}
export type CatalogGroup = { id: string; title: string; items: unknown[] }
export type Page = DashboardPage
export type Section = DashboardSection
export type Project = {
  id: string
  path: string
  name: string
  pinned?: boolean
}
export const directoryActions: Array<{
  id: Section | Page
  label: string
  icon: ReactNode
  kind: 'section' | 'page'
  experimental?: boolean
}> = [
  {
    id: 'runtime',
    label: '运行',
    icon: <Play />,
    kind: 'section',
    experimental: true
  },
  { id: 'config', label: '配置', icon: <Settings />, kind: 'section' },
  { id: 'backpack', label: '背包', icon: <Archive />, kind: 'section' },
  { id: 'plugins', label: '插件', icon: <Package />, kind: 'page' },
  { id: 'connections', label: '连接', icon: <Link />, kind: 'page' },
  { id: 'build', label: '发布', icon: <Send />, kind: 'page' }
]
export const emptyGitCommits: Array<{
  sha: string
  shortSha: string
  subject: string
  createdAt: string
}> = []
export const emptyGitBranches: Array<{
  name: string
  commits: typeof emptyGitCommits
}> = []

// 平台连接包通过 desktop.logo 声明平台图标名；这里映射到工作台图标。
export function platformLogoIcon(logo?: string): WorkbenchIcon {
  const text = (logo ?? '').toLowerCase()
  if (text.includes('qq') || text.includes('wechat') || text.includes('weixin'))
    return MessageSquare
  if (text.includes('discord')) return Gamepad2
  if (text.includes('kook')) return Headphones
  if (text.includes('telegram')) return Send
  return Bot
}

const taskTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})

export function formatTaskTime(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return taskTimeFormatter.format(date)
}

export type GitHTTPSAuthorization = {
  username: string
  token: string
}

export type GitCloneAttempt = 'completed' | 'authorization-required' | 'failed'

export function gitDestinationLabel(path: string) {
  return path || '选择存放位置'
}

export function formatBranchLabel(branch: string) {
  const limit = 48
  return branch.length > limit ? `${branch.slice(0, limit - 1)}…` : branch
}

export function isCompleteGitRepositoryURL(value: string) {
  return /^(https:\/\/(github\.com|gitee\.com)\/[\w.-]+\/[\w.-]+(?:\.git)?\/?|git@(github\.com|gitee\.com):[\w.-]+\/[\w.-]+(?:\.git)?)$/.test(
    value
  )
}

export type PM2RegistrationSettings = {
  name: string
  script: string
  autorestart: boolean
  maxRestarts: number
  maxMemory?: string
  env: Record<string, string>
  registered: boolean
  customConfig: boolean
}

export type ScriptControlItem = {
  name: string
  command: string
  running: boolean
  taskId?: string
  record?: string
}
