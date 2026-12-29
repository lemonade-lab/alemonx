import { expect, it, describe } from 'vitest'
import { backpackDirectory, robotAppToken } from '../src/lib/robotPaths'
import { guideStepPath, readRouteParams } from '../src/lib/routePaths'
import {
  readDashboardNavigation,
  writeDashboardNavigation
} from '../src/lib/dashboardNavigation'
import { endpointKey, queryEndpoint } from '../src/store/queryClient'
import { LiveBuffer, appendLatest } from '../src/lib/liveBuffer'

describe('workbench paths', () => {
  it.each(['C:\\机器人\\a', '/tmp/🌱 + /bot', '\\\\server\\共享\\app'])(
    'matches the server token for %s',
    root => {
      expect(robotAppToken(root)).toBe(Buffer.from(root).toString('base64url'))
    }
  )
  it.each([
    ['', ''],
    ['/tmp/demo///', '/tmp/demo/packages'],
    ['C:\\bot\\', 'C:\\bot\\packages'],
    ['\\\\host\\dir', '\\\\host\\dir\\packages']
  ])('resolves package directory %s', (root, expected) =>
    expect(backpackDirectory(root)).toBe(expected)
  )
  it('escapes each guide segment', () =>
    expect(guideStepPath('a/b ?#', 3)).toBe('/guide/a%2Fb%20%3F%23/step/3'))
  it('keeps zero padded strings and ignores invalid route values', () => {
    expect(readRouteParams({ step: '001', page: 2 })).toMatchObject({
      step: '001',
      page: undefined
    })
  })
  it('preserves repeated parameters and removes stale session state', () => {
    const nav = readDashboardNavigation(
      '?root=0001&section=config&editor=text&page=robot'
    )
    const search = writeDashboardNavigation(
      '?tag=1&tag=2&session=expired&build=git',
      nav
    )
    expect(readDashboardNavigation(search)).toEqual(nav)
    expect(new URLSearchParams(search).getAll('tag')).toEqual(['1', '2'])
    expect(search).not.toMatch(/session|build/)
  })
  it('maps old module links to plugins', () =>
    expect(readDashboardNavigation('?page=modules').page).toBe('plugins'))
  it('keeps DSH inside robot navigation', () =>
    expect(readDashboardNavigation('?page=build&dsh=1').page).toBe('robot'))
})
describe('query identity', () => {
  it('separates endpoints and projects', () => {
    expect(endpointKey('tasks', '01')).not.toEqual(endpointKey('tasks', '1'))
    expect(endpointKey('tasks', '01')).not.toEqual(endpointKey('logs', '01'))
  })
  it('uses the configured freshness interval', () => {
    const q = queryEndpoint<string, string>('demo', {
      query: x => x,
      staleTime: 15000
    })
    expect(q.options('foo')).toMatchObject({
      queryKey: ['demo', 'foo'],
      staleTime: 15000
    })
  })
})
describe('stream batches', () => {
  it('preserves ordering through wraps and successive drains', () => {
    const b = new LiveBuffer<number>(3)
    for (let i = 0; i < 10001; i++) b.push(i)
    expect(b.length).toBe(3)
    const batch = b.drain()
    b.push(42)
    expect(batch).toEqual([9998, 9999, 10000])
    expect(b.drain()).toEqual([42])
    expect(b.drain()).toEqual([])
  })
  it('discards pending messages after a snapshot', () => {
    const b = new LiveBuffer<number>(1)
    b.push(3)
    b.clear()
    expect(b.drain()).toEqual([])
  })
  it('retains the identity of rows that stay visible', () => {
    const a = [{ id: 1 }, { id: 2 }]
    const rows = appendLatest(a, [{ id: 3 }], 2)
    expect(rows[0]).toBe(a[1])
    expect(a).toHaveLength(2)
  })
  it('handles batches larger than the display limit', () =>
    expect(appendLatest([1], [2, 3, 4], 2)).toEqual([3, 4]))
  it('rejects zero capacity', () =>
    expect(() => new LiveBuffer(0)).toThrow(RangeError))
})
