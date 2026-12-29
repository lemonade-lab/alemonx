import { workbenchPaths } from './routePaths'
import { createContext, useContext, useState, type ReactNode } from 'react'
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  createMemoryHistory
} from '@tanstack/react-router'

import { Button } from '../components/Button'

const Shell = createContext<{
  children: ReactNode
  mainContent: boolean
} | null>(null)
function WorkbenchLayout() {
  const shell = useContext(Shell)
  if (!shell) return null
  return (
    <>
      {shell.mainContent && (
        <Button
          variant="primary"
          className="fixed top-2 left-2 z-[9999] -translate-y-[200%] focus:translate-y-0"
          onClick={() =>
            document
              .getElementById('workbench-content')
              ?.focus({ preventScroll: true })
          }
        >
          跳到正文
        </Button>
      )}
      {shell.children}
    </>
  )
}

function makeRouter(memory: boolean) {
  const root = createRootRoute({ component: WorkbenchLayout })
  const routeTree = root.addChildren(
    workbenchPaths.map(path =>
      createRoute({ getParentRoute: () => root, path })
    )
  )
  return createRouter({
    routeTree,
    history: memory
      ? createMemoryHistory({ initialEntries: ['/'] })
      : undefined,
    // Keep directory tokens, numeric-looking IDs and repeated parameters byte stable.
    parseSearch: raw => ({ raw }),
    stringifySearch: params =>
      typeof params.raw === 'string' ? params.raw : '',
    defaultPendingMs: 0
  })
}
export function WorkbenchRouter({
  children,
  mainContent = false,
  memory = false
}: {
  children: ReactNode
  mainContent?: boolean
  memory?: boolean
}) {
  const [router] = useState(() => makeRouter(memory))
  return (
    <Shell.Provider value={{ children, mainContent }}>
      <RouterProvider router={router} />
    </Shell.Provider>
  )
}
