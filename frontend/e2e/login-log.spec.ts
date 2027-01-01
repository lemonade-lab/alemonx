import { expect, test } from '@playwright/test'
import {
  filterForegroundLog,
  normalizeForegroundLog
} from '../src/lib/foregroundLogInterpreter'
import { isLoginCodeLog, loginLogQuery } from '../src/lib/loginLog'

test('验证码与前一条异常分开，可按登录请求编号定位', () => {
  const messages = ['ABC-12', 'xy_z09'].map(
    id => '[ALemonJS Console] 请求 ' + id + ' 的管理验证码：[测试]'
  )
  const logs = normalizeForegroundLog(
    ['[ERROR] connection failed', ...messages].join('\n')
  )
  expect(logs.map(item => item.level)).toEqual(['error', 'info', 'info'])
  expect(logs[1].domain).toBe('login')
  expect(isLoginCodeLog('stderr: ' + messages[1])).toBe(true)
  expect(isLoginCodeLog('[ERROR] 管理验证码异常')).toBe(false)
  const find = (input: string) =>
    filterForegroundLog(logs, {
      query: loginLogQuery(input),
      domains: [],
      levels: []
    })
  expect(find('')).toHaveLength(2)
  expect(find(' ABC-12 ')).toEqual([logs[1]])
})
