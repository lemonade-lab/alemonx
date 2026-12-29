import { readRouteParams } from '../lib/routePaths'
import { useCallback } from 'react'
import {
  useLocation as useRouterLocation,
  useRouter,
  useRouterState
} from '@tanstack/react-router'

export function useRouteParams() {
  return useRouterState({
    select: state => readRouteParams(state.matches.at(-1)?.params ?? {}),
    structuralSharing: true
  })
}

export function useLocation() {
  const location = useRouterLocation()
  return {
    pathname: location.pathname,
    search: location.searchStr,
    hash: location.hash ? '#' + location.hash : ''
  }
}
type Destination = string | { pathname: string; search?: string; hash?: string }
export function useNavigate() {
  const router = useRouter()
  return useCallback(
    (to: Destination, opts?: { replace?: boolean }) => {
      const href =
        typeof to === 'string'
          ? to
          : to.pathname + (to.search || '') + (to.hash || '')
      void router.navigate({ href, replace: opts?.replace, resetScroll: false })
    },
    [router]
  )
}
