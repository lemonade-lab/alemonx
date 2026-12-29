export const workbenchPaths = [
  '/',
  '/guide',
  '/guide/group/$group',
  '/guide/$goal/step/$step',
  '/dashboard/$page',
  '/desktop-window/$window',
  '$'
] as const

export function guideStepPath(goal: string, step: number) {
  return `/guide/${encodeURIComponent(goal)}/step/${step}` as const
}

export function readRouteParams(params: Record<string, unknown>) {
  const param = (key: string) =>
    typeof params[key] === 'string' ? params[key] : undefined
  return {
    goal: param('goal'),
    step: param('step'),
    group: param('group'),
    page: param('page'),
    window: param('window')
  }
}
