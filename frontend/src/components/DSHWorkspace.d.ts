export type DSHWorkspaceProps = {
  root: string
  robotRoots: string[]
  visible: boolean
  onOpenRuntime: (path: string, keepDSH: boolean, section?: 'runtime' | 'config' | 'backpack') => void
}
