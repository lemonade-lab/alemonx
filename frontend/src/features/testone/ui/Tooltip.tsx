import type { ReactElement, ReactNode } from 'react'
import {
  Tooltip as Root,
  TooltipContent,
  TooltipTrigger
} from '../../../components/ui/tooltip'
interface TooltipProps {
  content: ReactNode
  children: ReactElement
  placement?:
    | 'top'
    | 'bottom'
    | 'left'
    | 'right'
    | 'topright'
    | 'topleft'
    | 'bottomright'
    | 'bottomleft'
}
export function Tooltip({
  content,
  children,
  placement = 'top'
}: TooltipProps) {
  const side = placement.startsWith('top')
    ? 'top'
    : placement.startsWith('bottom')
      ? 'bottom'
      : placement === 'left'
        ? 'left'
        : 'right'
  const align =
    placement.length <= 6
      ? 'center'
      : placement.endsWith('left')
        ? 'end'
        : 'start'
  return (
    <Root>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side={side}
        align={align}
        hideWhenDetached
        className="px-2 py-1 text-sm rounded shadow-lg border bg-[var(--editorWidget-background,#18181b)] text-[var(--editorWidget-foreground,white)] border-[var(--editorWidget-border,transparent)] max-w-xs break-words whitespace-normal"
      >
        {content}
      </TooltipContent>
    </Root>
  )
}
