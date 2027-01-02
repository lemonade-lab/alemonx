import { isMobileDevice, useCompactViewport } from './useIsMobileViewport'
import {
  PHONE_VIEWPORT_QUERY,
  TABLET_WINDOW_QUERY
} from './viewportBreakpoints'

/** Matches the tablet/iPad shell breakpoint in styles.css. */
export const PAD_BREAKPOINT = TABLET_WINDOW_QUERY
export const PHONE_BREAKPOINT = PHONE_VIEWPORT_QUERY

export function isPadViewport(): boolean {
  return isMobileDevice() || window.matchMedia(PAD_BREAKPOINT).matches
}

export function useIsPadViewport(): boolean {
  return useCompactViewport(PAD_BREAKPOINT)
}

export function useIsPhoneViewport(): boolean {
  return useCompactViewport(PHONE_BREAKPOINT)
}
