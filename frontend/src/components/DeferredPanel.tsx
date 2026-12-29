import { Suspense, type ReactNode } from 'react'
import { Skeleton } from './ui/Skeleton'
import { ErrorBoundary } from './ErrorBoundary'

export function DeferredPanel({
  children,
  label,
  preview = false
}: {
  children: ReactNode
  label: string
  preview?: boolean
}) {
  return (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div
            className="grid min-h-14 min-w-0 content-start gap-3 p-4 text-sm"
            role="status"
          >
            <span>正在加载{label}…</span>
            {preview && (
              <>
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/4" />
              </>
            )}
          </div>
        }
      >
        {children}
      </Suspense>
    </ErrorBoundary>
  )
}
