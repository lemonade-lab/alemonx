// Adapted from shadcn/ui (new-york-v4), see LICENSE.shadcn.
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import type { ComponentProps } from 'react'
import { GLOBAL_MODAL_Z_INDEX } from '../Modal'

export function TooltipProvider(
  props: ComponentProps<typeof TooltipPrimitive.Provider>
) {
  return (
    <TooltipPrimitive.Provider
      delayDuration={300}
      skipDelayDuration={400}
      {...props}
    />
  )
}
export const Tooltip = TooltipPrimitive.Root
export const TooltipTrigger = TooltipPrimitive.Trigger

export function TooltipContent({
  children,
  sideOffset = 4,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        collisionPadding={8}
        hideWhenDetached
        style={{ zIndex: GLOBAL_MODAL_Z_INDEX + 1 }}
        className="max-w-[min(20rem,90vw)] max-h-[var(--radix-tooltip-content-available-height)] overflow-hidden rounded-md bg-zinc-900 px-3 py-1.5 text-xs wrap-anywhere text-white shadow-md"
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="fill-zinc-900" />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}
