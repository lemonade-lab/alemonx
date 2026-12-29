import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { DesktopWindow } from '../../components/DesktopWindow'

// Kept as an exported compatibility surface while every caller uses the
// shared window chrome, geometry and container-query contract.
export function FloatingWindow({
  open,
  minimized,
  title,
  subtitle,
  icon,
  actions,
  onClose,
  onMinimize,
  zIndex,
  onActivate,
  initialPosition,
  width = 860,
  height = 620,
  children
}: {
  open: boolean
  minimized: boolean
  title: string
  subtitle?: string
  icon: ReactNode
  actions?: ReactNode
  onClose: () => void
  onMinimize: () => void
  zIndex: number
  onActivate: () => void
  initialPosition?: { left: number; top: number }
  width?: number
  height?: number
  children: ReactNode
}) {
  const id = useId()
  const priorFocus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!open || minimized) return
    const opener = document.activeElement
    priorFocus.current = opener instanceof HTMLElement ? opener : null
    return () => {
      const target = priorFocus.current
      queueMicrotask(() => {
        if (target?.isConnected && document.activeElement === document.body) {
          target.focus({ preventScroll: true })
        }
      })
    }
  }, [open, minimized])
  return (
    <DesktopWindow
      id={`legacy-window-${id}`}
      open={open}
      minimized={minimized}
      title={title}
      subtitle={subtitle}
      icon={icon}
      actions={actions}
      onClose={onClose}
      onMinimize={onMinimize}
      zIndex={zIndex}
      onActivate={onActivate}
      initialPosition={initialPosition}
      width={width}
      height={height}
    >
      {children}
    </DesktopWindow>
  )
}
