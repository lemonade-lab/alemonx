import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './store/queryClient'
import { DeferredPanel } from './components/DeferredPanel'
import type { AuthStatus } from './lib/workbenchAuth'
import { AuthGate } from './components/AuthControl'
import { ErrorBoundary } from './components/ErrorBoundary'
import { restoreStore } from './store/guideStore'
import { WorkbenchHeader } from './components/WorkbenchHeader'
import { isMobileDevice } from './hooks/useIsMobileViewport'
import { desktopPlatform } from './components/nativeWindow'
import {
  auxiliaryName,
  loadAuxiliaryWindow,
  loadWorkbench,
  type prepareWorkbenchRoute
} from './lib/workbenchRoutes'

const LazyRouter = lazy(() =>
  import('./lib/router').then(m => ({ default: m.WorkbenchRouter }))
)
const LazyWorkbench = lazy(loadWorkbench)
const LazyAuxiliaryWindow = lazy(loadAuxiliaryWindow)

if (isMobileDevice()) document.documentElement.dataset.mobileDevice = 'true'
if (desktopPlatform) {
  document.documentElement.dataset.nativeDesktop = desktopPlatform
  window.addEventListener('storage', event => {
    if (event.key !== 'alemonjs-theme') return
    const theme = event.newValue
    if (theme !== 'light' && theme !== 'dark') return
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    window.dispatchEvent(new Event('alx:theme-changed'))
  })
}

export async function renderApp(
  initialStatus: Promise<AuthStatus>,
  ready: Awaited<ReturnType<typeof prepareWorkbenchRoute>>
) {
  await restoreStore()
  const WorkbenchRouter = ready?.router ?? LazyRouter
  const Workbench = ready?.workbench ?? LazyWorkbench
  const AuxiliaryWindow = ready?.auxiliary ?? LazyAuxiliaryWindow
  if (desktopPlatform === 'mac') {
    const { connectDesktopTrayNetwork } =
      await import('./lib/desktopTrayNetwork')
    connectDesktopTrayNetwork(!auxiliaryName)
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          {desktopPlatform && <WorkbenchHeader fallback />}
          <AuthGate initialStatus={initialStatus}>
            {status => (
              <Suspense fallback={<p role="status">正在启动工作台…</p>}>
                <WorkbenchRouter mainContent={!auxiliaryName}>
                  {auxiliaryName ? (
                    <Suspense
                      fallback={
                        <p
                          className="native-auxiliary-content p-4"
                          role="status"
                        >
                          正在加载…
                        </p>
                      }
                    >
                      <AuxiliaryWindow name={auxiliaryName} />
                    </Suspense>
                  ) : (
                    <DeferredPanel label="工作台">
                      <Workbench
                        initialGuide={ready?.guide}
                        initialRobots={
                          ready?.status === status
                            ? ready.initialRobots
                            : undefined
                        }
                      />
                    </DeferredPanel>
                  )}
                </WorkbenchRouter>
              </Suspense>
            )}
          </AuthGate>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>
  )
}
