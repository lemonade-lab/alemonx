import { updateWorkbench } from './guideStore'
import { preferenceStorage } from '../lib/desktopPreferences'

const workspacePersistKey = 'persist:alemonx-workspace'
const isPrivateDraft = (key: string) =>
  key.endsWith(':.env') ||
  key.endsWith(':.npmrc') ||
  key.endsWith(':alemon.config.yaml') ||
  key.endsWith(':alemon.config.yml')

// Remove values stored by older releases before reading persisted state.
// Filtering future writes alone would otherwise leave
// an old raw value in localStorage until the next state change.
function removeLegacyPrivateDrafts() {
  try {
    const stored = preferenceStorage.getItem(workspacePersistKey)
    if (!stored) return
    const state = JSON.parse(stored) as Record<string, string>
    const drafts = JSON.parse(state.drafts ?? '{}') as Record<string, string>
    const cleanDrafts = Object.fromEntries(
      Object.entries(drafts).filter(([key]) => !isPrivateDraft(key))
    )
    if (Object.keys(cleanDrafts).length === Object.keys(drafts).length) return
    state.drafts = JSON.stringify(cleanDrafts)
    preferenceStorage.setItem(workspacePersistKey, JSON.stringify(state))
  } catch {
    // Persisted workspace data is optional; ignore malformed legacy entries.
  }
}

export type WorkspaceProject = {
  id: string
  path: string
  name: string
  pinned?: boolean
}
const legacyRobotListKey = 'alemonx-legacy-robot-list'
type LegacyRobots = { projects: WorkspaceProject[]; activeProjectID: string }

export function readLegacyRobots(): LegacyRobots {
  try {
    const saved = JSON.parse(
      preferenceStorage.getItem(legacyRobotListKey) ?? '{}'
    ) as Partial<LegacyRobots>
    return {
      projects: Array.isArray(saved.projects)
        ? saved.projects.filter(item => typeof item?.path === 'string')
        : [],
      activeProjectID:
        typeof saved.activeProjectID === 'string' ? saved.activeProjectID : ''
    }
  } catch {
    return { projects: [], activeProjectID: '' }
  }
}

export function clearLegacyRobots() {
  preferenceStorage.removeItem(legacyRobotListKey)
}

export function migrateWorkspaceStorage() {
  removeLegacyPrivateDrafts()
  try {
    const raw = preferenceStorage.getItem(workspacePersistKey)
    if (raw) {
      const saved = JSON.parse(raw) as Record<string, string>
      if (saved.projects || saved.activeProjectID) {
        const projects = JSON.parse(saved.projects ?? '[]')
        if (
          Array.isArray(projects) &&
          projects.length &&
          !preferenceStorage.getItem(legacyRobotListKey)
        ) {
          preferenceStorage.setItem(
            legacyRobotListKey,
            JSON.stringify({
              projects,
              activeProjectID: JSON.parse(saved.activeProjectID ?? '""')
            })
          )
        }
        delete saved.projects
        delete saved.activeProjectID
        preferenceStorage.setItem(workspacePersistKey, JSON.stringify(saved))
      }
    }
  } catch {
    // An unreadable legacy browser list must not block account data.
  }
}

type WorkspaceState = {
  projects: WorkspaceProject[]
  activeProjectID: string
  drafts: Record<string, string>
  // One in-memory configuration document per robot root. It is deliberately
  // separate from generic file drafts, because several dashboard features
  // edit alemon.config.yaml without going through the text editor.
  robotConfigs: Record<string, string>
  developerMode: boolean
}

const initialState: WorkspaceState = {
  projects: [],
  activeProjectID: '',
  drafts: {},
  robotConfigs: {},
  developerMode: false
}
export const workspaceDefaults = initialState

export function replaceAccountRobots(payload: LegacyRobots) {
  updateWorkbench(root => {
    const state = root.workspace
    state.projects = payload.projects
    state.activeProjectID = payload.activeProjectID
  })
}

export function setDraft(payload: { key: string; content: string }) {
  updateWorkbench(root => {
    const state = root.workspace
    if (state.drafts[payload.key] === payload.content) return
    state.drafts[payload.key] = payload.content
  })
}

export function setRobotConfig(payload: { root: string; content: string }) {
  updateWorkbench(root => {
    const state = root.workspace
    if (payload.root && state.robotConfigs[payload.root] !== payload.content)
      state.robotConfigs[payload.root] = payload.content
  })
}

export function setDeveloperMode(payload: boolean) {
  updateWorkbench(root => {
    const state = root.workspace
    state.developerMode = payload
  })
}

export function clearDraft(payload: string) {
  updateWorkbench(root => {
    const state = root.workspace
    delete state.drafts[payload]
  })
}

// Environment, npm registry and robot configuration files can contain tokens,
// passwords and connection credentials. Keep an unsaved edit while the page
// is open, but never write those values to browser preferenceStorage.
export function publicWorkspace(state: Partial<WorkspaceState>) {
  return {
    drafts: Object.fromEntries(
      Object.entries(state.drafts ?? {}).filter(
        ([key, content]) => !isPrivateDraft(key) && typeof content === 'string'
      )
    ),
    developerMode: state.developerMode === true
  }
}
