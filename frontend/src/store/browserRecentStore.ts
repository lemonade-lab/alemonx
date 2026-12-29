import { updateWorkbench } from './guideStore'

const recentSiteLimit = 6

function recentSiteOrigin(address: string) {
  try {
    const url = new URL(address)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      [...url.searchParams.keys()].some(key => /token/i.test(key))
    ) {
      return null
    }
    // Store only the origin. Paths, queries and hashes may contain credentials.
    return url.origin
  } catch {
    return null
  }
}

type BrowserRecentState = { sites: string[] }

export const browserRecentDefaults = { sites: [] } as BrowserRecentState

export function rememberOrigin(payload: string) {
  updateWorkbench(root => {
    const state = root.browserRecent
    const origin = recentSiteOrigin(payload)
    if (!origin || state.sites[0] === origin) return
    state.sites = [
      origin,
      ...state.sites.filter(site => site !== origin)
    ].slice(0, recentSiteLimit)
  })
}

export function recordBrowserSite(address: URL) {
  const origin = recentSiteOrigin(address.href)
  if (origin) rememberOrigin(origin)
}
export function restoreRecent({ sites }: Partial<BrowserRecentState>) {
  return {
    sites: Array.isArray(sites)
      ? [
          ...new Set(
            sites.filter(
              site =>
                typeof site === 'string' && recentSiteOrigin(site) === site
            )
          )
        ].slice(0, recentSiteLimit)
      : []
  }
}
