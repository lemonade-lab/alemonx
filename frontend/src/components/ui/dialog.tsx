// Adapted from shadcn/ui (new-york-v4), see LICENSE.shadcn.
import * as DialogPrimitive from '@radix-ui/react-dialog'
import type { ComponentProps } from 'react'
import { GLOBAL_MODAL_Z_INDEX } from '../Modal'
import { CloseIcon } from '../icons'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogTitle = DialogPrimitive.Title
export const DialogDescription = DialogPrimitive.Description

export function DialogContent({
  children,
  className = '',
  style,
  onEscapeKeyDown,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="dialog-overlay"
        className="fixed inset-0 bg-black/45"
        style={{ zIndex: GLOBAL_MODAL_Z_INDEX }}
      />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        onEscapeKeyDown={event => {
          if (event.isComposing || event.keyCode === 229) event.preventDefault()
          else onEscapeKeyDown?.(event)
        }}
        className={`fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-h-dvh max-w-[100vw] overscroll-contain outline-none ${className}`}
        style={{ zIndex: GLOBAL_MODAL_Z_INDEX, ...style }}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          data-slot="dialog-close"
          aria-label="关闭"
          className="absolute top-2 right-2 grid size-8 bg-inherit place-items-center rounded hover:bg-black/10 focus-visible:outline-2"
        >
          <CloseIcon width={16} height={16} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
