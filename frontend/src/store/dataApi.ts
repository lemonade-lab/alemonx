import { queryEndpoint, mutationEndpoint } from './queryClient'
import type { SQLConnection } from '../lib/connectModels'
export type ConnectOperation = {
  connection: SQLConnection
  action:
    | 'test'
    | 'databases'
    | 'schemas'
    | 'tables'
    | 'browse'
    | 'structure'
    | 'indexes'
    | 'query'
  schema?: string
  table?: string
  offset?: number
  sql?: string
  write?: boolean
  confirmed?: boolean
}
export type SQLResult = {
  columns: string[]
  rows: unknown[][]
  affected: number
  truncated: boolean
  systemDatabase?: boolean
}
export type RedisConnection = {
  address: string
  username: string
  password: string
  db: number
}
export const dataApi = {
  connectSQL: mutationEndpoint<SQLResult, ConnectOperation>('connectSQL', {
    query: body => ({ url: 'data/connect', method: 'POST', body })
  }),
  defaultSQLite: mutationEndpoint<{ path: string }, void>('defaultSQLite', {
    query: () => ({ url: 'data/sqlite/default', method: 'POST', body: {} })
  }),
  dataCatalog: queryEndpoint<{ sqlite: string[]; redisAddress: string }, void>(
    'dataCatalog',
    {
      query: () => 'data/catalog',
      providesTags: ['SystemRedis'],
      keepUnusedDataFor: 0
    }
  ),
  dataSQL: mutationEndpoint<
    SQLResult,
    { path: string; sql: string; write?: boolean; confirmed?: boolean }
  >('dataSQL', {
    query: body => ({ url: 'data/sql', method: 'POST', body })
  }),
  dataRedis: mutationEndpoint<
    { value: unknown },
    RedisConnection & {
      args: string[]
      confirmed?: boolean
      expected?: string
    }
  >('dataRedis', {
    query: body => ({ url: 'data/redis', method: 'POST', body })
  })
}

export const useConnectSQLMutation = dataApi.connectSQL.useWrite
export const useDataCatalogQuery = dataApi.dataCatalog.useRead
export const useDataSQLMutation = dataApi.dataSQL.useWrite
export const useDataRedisMutation = dataApi.dataRedis.useWrite
export const useDefaultSQLiteMutation = dataApi.defaultSQLite.useWrite

export function dataError(error: unknown) {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = error.data as { error?: string } | undefined
    if (typeof data?.error === 'string') return data.error
  }
  return '请求未完成，请检查连接后重试。'
}
