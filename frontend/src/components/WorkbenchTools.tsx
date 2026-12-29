import { useState, useEffect, useId, useRef, type ReactNode } from 'react'
import { MoreHorizontal } from './icons'
import {
  useViewportPopoverPosition,
  type PopoverPlacement
} from '../hooks/useViewportPopoverPosition'

export function WorkbenchTools({
  children,
  keepMounted = false,
  label = '操作',
  menuLabel = '操作菜单',
  icon = <MoreHorizontal className="size-4" aria-hidden="true" />,
  triggerView,
  menuClassName,
  align,
  placement = 'bottom',
  restoreFocusOnClose = false
}: {
  children: ReactNode | ((close: () => void, open: boolean) => ReactNode)
  keepMounted?: boolean
  label?: string
  menuLabel?: string
  icon?: ReactNode
  triggerView?: { className: string; title?: string; content: ReactNode }
  menuClassName?: string
  align?: 'start' | 'end'
  placement?: PopoverPlacement
  restoreFocusOnClose?: boolean
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const style = useViewportPopoverPosition({
    anchor: trigger.current?.getBoundingClientRect() ?? null,
    anchorRef: trigger,
    open,
    align,
    placement,
    keepBelowAnchor: placement === 'bottom',
    popoverRef: menu
  })
  const close = () => {
    setOpen(false)
    if (restoreFocusOnClose) trigger.current?.focus()
    window.dispatchEvent(
      new CustomEvent('alx:top-tool-open', { detail: 'close' })
    )
  }
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false)
        window.dispatchEvent(
          new CustomEvent('alx:top-tool-open', { detail: 'close' })
        )
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, setOpen])
  return (
    <div
      ref={root}
      className="workbench-tools relative min-w-0"
      onKeyDown={event => {
        if (!open || event.key !== 'Escape' || event.defaultPrevented) return
        const expanded = menu.current?.querySelector<HTMLButtonElement>(
          'button[aria-haspopup="dialog"][aria-expanded="true"]'
        )
        event.preventDefault()
        event.stopPropagation()
        if (expanded) {
          window.dispatchEvent(
            new CustomEvent('alx:top-tool-open', { detail: 'close' })
          )
          expanded.focus()
        } else {
          close()
          trigger.current?.focus()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`workbench-menu-trigger ${triggerView?.className ?? 'icon-button size-8 p-0'}`}
        aria-label={label}
        title={triggerView?.title ?? label}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown' || event.nativeEvent.isComposing) return
          event.preventDefault()
          setOpen(true)
          requestAnimationFrame(() => {
            if (
              trigger.current !== document.activeElement ||
              !menu.current ||
              menu.current.hidden
            )
              return
            Array.from(
              menu.current.querySelectorAll<HTMLElement>(
                'button:enabled, a[href], input:enabled, select:enabled, [tabindex="0"]'
              )
            )
              .find(item => item.getClientRects().length > 0)
              ?.focus()
          })
        }}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {triggerView ? triggerView.content : icon}
      </button>
      <div
        ref={menu}
        id={id}
        role="region"
        aria-label={menuLabel}
        hidden={!open}
        style={style}
        className={`workbench-tools-menu ${menuClassName ?? (typeof children === 'function' ? 'workbench-settings-menu' : '')}`}
      >
        {typeof children === 'function'
          ? (open || keepMounted) && children(close, open)
          : children}
      </div>
    </div>
  )
}
