import { createStore, useStore } from 'zustand'
import { produce, type Draft } from 'immer'
import { preferenceStorage } from '../lib/desktopPreferences'
import { navigationDefaults, migrateNavigationValues } from './navigationStore'
import { browserRecentDefaults, restoreRecent } from './browserRecentStore'
import {
  migrateWorkspaceStorage,
  workspaceDefaults,
  publicWorkspace
} from './workspaceStore'
import { dataPreferencesDefaults, restoreData } from './dataStore'

export type DeveloperConfig = {
  language: string
  eslint: string
  git: string
  pm2: string
  manager: string
  image: string
  style: string
  skills: string
  capabilities: string[]
}
export type ProjectDraft = {
  name: string
  destinationMode: 'current' | 'custom'
  destination: string
}
type GuideState = { developer: DeveloperConfig; project: ProjectDraft }

const initialState: GuideState = {
  developer: {
    language: 'js',
    eslint: 'no',
    git: 'yes',
    pm2: 'yes',
    manager: 'yarn',
    image: 'none',
    style: 'css',
    skills: 'yes',
    capabilities: []
  },
  project: { name: 'alemonb', destinationMode: 'current', destination: '' }
}

export const guideDefaults = initialState

export function setDeveloper(payload: Partial<DeveloperConfig>) {
  updateWorkbench(root => {
    const state = root.guide
    Object.assign(state.developer, payload)
  })
}

export function setProject(payload: Partial<ProjectDraft>) {
  updateWorkbench(root => {
    const state = root.guide
    Object.assign(state.project, payload)
  })
}

export function toggleCapability(payload: string) {
  updateWorkbench(root => {
    const state = root.guide
    const current = state.developer.capabilities ?? []
    state.developer.capabilities = current.includes(payload)
      ? current.filter(item => item !== payload)
      : [...current, payload]
  })
}

function initialWorkbench() {
  return {
    guide: guideDefaults,
    workspace: workspaceDefaults,
    dataPreferences: dataPreferencesDefaults,
    navigation: navigationDefaults,
    browserRecent: browserRecentDefaults
  }
}
export type RootState = ReturnType<typeof initialWorkbench>
let instance: ReturnType<typeof createWorkbench> | undefined
function createWorkbench() {
  return createStore<RootState>()(initialWorkbench)
}
function workbench() {
  return (instance ??= createWorkbench())
}
export function getWorkbenchState() {
  return workbench().getState()
}
export function updateWorkbench(recipe: (state: Draft<RootState>) => void) {
  workbench().setState(produce<RootState>(recipe))
}
export function useWorkbench<T>(select: (state: RootState) => T) {
  return useStore(workbench(), select)
}

// Keep the existing per-field JSON format for desktop preferences and rollback.
function bindPreferences<K extends keyof RootState>(
  key: K,
  suffix: string,
  version: number,
  restore: (saved: Partial<RootState[K]>) => Partial<RootState[K]>,
  select: (state: RootState[K]) => Partial<RootState[K]> = state => state
) {
  const storageKey = 'persist:alemonx-' + suffix
  const api = workbench()
  let lastSaved: string | null = null
  try {
    lastSaved = preferenceStorage.getItem(storageKey)
    const saved = JSON.parse(lastSaved ?? '{}') as Record<string, string>
    const fields = Object.fromEntries(
      Object.keys(select(api.getState()[key])).flatMap(field => {
        try {
          return saved[field] === undefined
            ? []
            : [[field, JSON.parse(saved[field])]]
        } catch {
          return []
        }
      })
    )
    const next = restore(fields as Partial<RootState[K]>)
    api.setState(state => ({ ...state, [key]: { ...state[key], ...next } }))
  } catch {
    /* Invalid legacy preferences leave this domain at defaults. */
  }
  const save = (state: RootState) => {
    const data = select(state[key])
    const fields = Object.fromEntries(
      Object.entries({ ...data, _persist: { version, rehydrated: true } }).map(
        ([field, value]) => [field, JSON.stringify(value)]
      )
    )
    try {
      const value = JSON.stringify(fields)
      if (value === lastSaved) return
      preferenceStorage.setItem(storageKey, value)
      lastSaved = value
    } catch {
      /* Quota limits must not prevent UI updates. */
    }
  }
  save(api.getState())
  api.subscribe((state, previous) => {
    if (state[key] !== previous[key]) save(state)
  })
}
let restored = false
export async function restoreStore() {
  if (restored) return
  migrateWorkspaceStorage()
  bindPreferences('guide', 'guide', -1, saved => ({
    developer: { ...guideDefaults.developer, ...saved.developer },
    project: { ...guideDefaults.project, ...saved.project }
  }))
  bindPreferences(
    'workspace',
    'workspace',
    -1,
    publicWorkspace,
    publicWorkspace
  )
  bindPreferences('navigation', 'navigation', 3, saved => ({
    values: migrateNavigationValues(saved.values)
  }))
  bindPreferences('browserRecent', 'browser-recent', 1, restoreRecent)
  bindPreferences('dataPreferences', 'data', 5, restoreData)
  restored = true
}
