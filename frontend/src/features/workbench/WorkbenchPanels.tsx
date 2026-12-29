import { lazy } from 'react'

export const EcosystemMarket = lazy(() =>
  import('../../components/EcosystemMarket').then(module => ({
    default: module.EcosystemMarket
  }))
)
export const DataWorkspace = lazy(
  () => import('../../components/data/DataWorkspace')
)

export const NpmPublishPanel = lazy(() =>
  import('../../components/NpmPublishPanel').then(module => ({
    default: module.NpmPublishPanel
  }))
)

export const GitReleasePanelNext = lazy(() =>
  import('../../components/GitReleasePanelNext').then(module => ({
    default: module.GitReleasePanelNext
  }))
)
export const TerminalPanel = lazy(() =>
  import('../../components/TerminalPanel').then(module => ({
    default: module.TerminalPanel
  }))
)
export const PM2LogsPanel = lazy(() =>
  import('../../components/PM2LogsPanel').then(module => ({
    default: module.PM2LogsPanel
  }))
)
export const ReadonlyConsole = lazy(() =>
  import('../../components/ReadonlyConsole').then(module => ({
    default: module.ReadonlyConsole
  }))
)
