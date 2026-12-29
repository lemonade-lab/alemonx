import { useRef } from 'react'
import { useViewportPopoverPosition } from './useViewportPopoverPosition'

export function useWorkbenchSubmenu(enabled: boolean, open: boolean) {
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const anchor = root.current?.getBoundingClientRect() ?? null
  const style = useViewportPopoverPosition({
    anchor,
    open: enabled && open,
    popoverRef: panel,
    placement:
      anchor && anchor.right + 400 > window.innerWidth ? 'left' : 'right'
  })
  return { root, panel, style: enabled ? style : undefined }
}
