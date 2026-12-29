import { updateWorkbench } from './guideStore'
import { migrateDataTab, type DataTab } from '../lib/dataNavigation'
import {
  migrateConnections,
  type ConnectionProfile
} from '../lib/connectModels'

type DataPreferences = {
  tab: DataTab
  sqlitePaths: string[]
  sqliteNames: Record<string, string>
  connections: ConnectionProfile[]
}
const initialState: DataPreferences = {
  tab: 'redis-browser',
  sqlitePaths: [],
  sqliteNames: {},
  connections: []
}
export const dataPreferencesDefaults = initialState

export function saveConnection(payload: ConnectionProfile) {
  updateWorkbench(root => {
    const state = root.dataPreferences
    state.connections = migrateConnections(
      [payload, ...state.connections.filter(c => c.id !== payload.id)],
      [],
      {}
    ).slice(0, 50)
  })
}

export function forgetConnection(payload: string) {
  updateWorkbench(root => {
    const state = root.dataPreferences
    state.connections = state.connections.filter(c => c.id !== payload)
  })
}

export function setDataTab(payload: DataPreferences['tab']) {
  updateWorkbench(root => {
    const state = root.dataPreferences
    state.tab = payload
  })
}

export function rememberSQLite(payload: string) {
  updateWorkbench(root => {
    const state = root.dataPreferences
    state.sqlitePaths = [
      payload,
      ...state.sqlitePaths.filter(p => p !== payload)
    ].slice(0, 12)
    state.sqliteNames = Object.fromEntries(
      Object.entries(state.sqliteNames).filter(([path]) =>
        state.sqlitePaths.includes(path)
      )
    )
  })
}

export function forgetSQLite(payload: string) {
  updateWorkbench(root => {
    const state = root.dataPreferences
    state.sqlitePaths = state.sqlitePaths.filter(p => p !== payload)
    delete state.sqliteNames[payload]
  })
}

export function nameSQLite(payload: { path: string; name: string }) {
  updateWorkbench(root => {
    const state = root.dataPreferences
    if (state.sqlitePaths.includes(payload.path))
      state.sqliteNames[payload.path] = payload.name.trim().slice(0, 80)
  })
}

export function restoreData(data: Partial<DataPreferences>) {
  const sqlitePaths = Array.isArray(data.sqlitePaths)
    ? data.sqlitePaths.filter(p => typeof p === 'string').slice(0, 12)
    : []
  return {
    tab: migrateDataTab(data.tab),
    connections: migrateConnections(
      data.connections,
      sqlitePaths,
      data.sqliteNames ?? {}
    ),
    sqliteNames: Object.fromEntries(
      Object.entries(data.sqliteNames ?? {})
        .filter(
          ([path, name]) =>
            sqlitePaths.includes(path) && typeof name === 'string'
        )
        .map(([path, name]) => [path, name.slice(0, 80)])
    ),
    sqlitePaths
  }
}
