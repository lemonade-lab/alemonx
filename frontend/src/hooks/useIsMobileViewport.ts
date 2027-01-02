import { useEffect, useState } from 'react'
import { WORKBENCH_NAVIGATION_QUERY } from './viewportBreakpoints'

/** Matches the stacked project navigation layout in styles.css. */
export const WORKBENCH_NAVIGATION_BREAKPOINT = WORKBENCH_NAVIGATION_QUERY
/** @deprecated Prefer WORKBENCH_NAVIGATION_BREAKPOINT for clarity. */
export const MOBILE_BREAKPOINT = WORKBENCH_NAVIGATION_BREAKPOINT

// Device identity survives rotation, split-screen and a connected mouse.
// A narrow desktop still needs a compact layout, but is not a mobile host.
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  return (
    /ALemonXMobile\/|Android|iPhone|iPad|iPod/i.test(nav.userAgent) ||
    nav.userAgentData?.mobile === true ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1) ||
    (nav.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse) and (hover: none)').matches)
  )
}

export function useCompactViewport(query: string): boolean {
  const [compact, setCompact] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setCompact(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return isMobileDevice() || compact
}

export function useIsMobileViewport(): boolean {
  return useCompactViewport(WORKBENCH_NAVIGATION_BREAKPOINT)
}
