import type { KeyboardEvent } from 'react'

export function navigateMenu(event: KeyboardEvent<HTMLElement>) {
  const { key, currentTarget, target } = event
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)
  )
    return
  if (
    target instanceof Element &&
    target.closest('input, textarea, select, [contenteditable=true]')
  )
    return
  const entries = Array.from(
    currentTarget.querySelectorAll<HTMLButtonElement>(
      'button:enabled:not([aria-disabled=true])'
    )
  ).filter(
    item =>
      item.closest('[role=menu]') === currentTarget &&
      item.getClientRects().length > 0
  )
  if (!entries.length) return
  event.preventDefault()
  event.stopPropagation()
  const current = entries.findIndex(item => item === document.activeElement)
  const index =
    key === 'Home'
      ? 0
      : key === 'End'
        ? entries.length - 1
        : key === 'ArrowDown'
          ? (current + 1) % entries.length
          : current <= 0
            ? entries.length - 1
            : current - 1
  entries[index].focus()
}
