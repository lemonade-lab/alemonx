export type Mirror = { name: string; url: string }

export type Goal = {
  id: string
  title: string
  description: string
  steps: string[]
  downloadUrl?: string
  mirrors?: Mirror[]
}

export type Check = {
  id: string
  name: string
  status: 'ready' | 'missing' | 'warning' | 'outdated'
  detail: string
  suggestion: string
  optional?: boolean
}

export type Report = {
  ready: boolean
  platform: string
  checks: Check[]
  checkedAt: string
}

export type ProjectConfig = {
  template: 'bot' | 'dev'
  name: string
  destinationMode: 'current' | 'custom'
  destination: string
  language: string
  runtime?: 'node' | 'bun'
  packageManager: string
  eslint: boolean
  initializeGit: boolean
  usePM2: boolean
  imageMode: string
  styleMode: string
  downloadSkills: boolean
  developmentPackages: string[]
  resourceIDs?: string[]
}

export type Creation = {
 path?: string
 status?: string
 logs?: string[]
 resume?: string
 failedStage?: string
 started?: number
 stage?: string
 detail?: string
 configKey?: string
}
export type ReleaseAsset = { name: string; url: string; size: number }
export type Release = {
  tag: string
  name: string
  url: string
  publishedAt: string
  assets: ReleaseAsset[]
}
