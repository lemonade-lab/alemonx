import { QueryClient, useQuery, useMutation } from '@tanstack/react-query'
import { useCallback, useState, useLayoutEffect, useRef } from 'react'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: Infinity,
      gcTime: 3600000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      networkMode: 'always'
    },
    mutations: { retry: false, gcTime: 0, networkMode: 'always' }
  }
})
type RequestSpec =
  string | { url: string; method?: string; body?: unknown; timeout?: number }
type ApiError = { status: number | string; data?: unknown; error?: string }
type Tag = string | { type: string; id?: string | number }
type Tags<T, A> =
  | Tag[]
  | ((result: T | undefined, error: ApiError | undefined, arg: A) => Tag[])
type Endpoint<T, A> = {
  query: (arg: A) => RequestSpec
  keepUnusedDataFor?: number
  staleTime?: number
  providesTags?: Tags<T, A>
  invalidatesTags?: Tags<T, A>
  onSuccess?: (data: T) => void
}
type Options<T> = {
  skip?: boolean
  refetchOnMountOrArgChange?: boolean
  pollingInterval?: number | ((data: T | undefined) => number)
}

async function request<T>(spec: RequestSpec, signal?: AbortSignal): Promise<T> {
  const { url, method, body, timeout } =
    typeof spec === 'string' ? { url: spec } : spec
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = timeout ? setTimeout(abort, timeout) : undefined
  try {
    const form = body instanceof FormData
    const response = await fetch('/api/v1/' + url, {
      method,
      signal: controller.signal,
      headers:
        !form && body !== undefined
          ? { 'Content-Type': 'application/json' }
          : undefined,
      body: form ? body : JSON.stringify(body)
    })
    const raw = await response.text()
    let data: unknown
    try {
      data = raw ? JSON.parse(raw) : null
    } catch {
      throw { status: 'PARSING_ERROR', data: raw, error: '响应格式不正确' }
    }
    if (!response.ok) throw { status: response.status, data }
    return data as T
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error) throw error
    throw {
      status:
        controller.signal.aborted && !signal?.aborted
          ? 'TIMEOUT_ERROR'
          : 'FETCH_ERROR',
      error: String(error)
    }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

function resolveTags<T, A>(
  tags: Tags<T, A> | undefined,
  arg: A,
  data?: T,
  error?: ApiError
) {
  return typeof tags === 'function' ? tags(data, error, arg) : (tags ?? [])
}
// A burst can arrive faster than a task snapshot. Finish the current request
// before consuming the next dirty flag so slow connections still make progress.
export function createTaskRefresh(
  refresh = () => invalidate(['OperationTasks'], false)
) {
  let timer: number | undefined
  let dirty = false
  let fetching = false
  const schedule = () => {
    dirty = true
    if (fetching || timer !== undefined) return
    timer = window.setTimeout(async () => {
      timer = undefined
      dirty = false
      fetching = true
      try {
        await refresh()
      } finally {
        fetching = false
        if (dirty) schedule()
      }
    }, 200)
  }
  return {
    schedule,
    dispose() {
      dirty = false
      window.clearTimeout(timer)
    }
  }
}

export function invalidate(tags: Tag[], cancelRefetch = true) {
  if (!tags.length) return
  return queryClient.invalidateQueries({
    predicate: query => {
      const provided = query.meta?.tags as Tag[] | undefined
      return (
        provided?.some(value =>
          tags.some(tag => {
            const a = typeof tag === 'string' ? { type: tag } : tag
            const b = typeof value === 'string' ? { type: value } : value
            return a.type === b.type && (a.id === undefined || a.id === b.id)
          })
        ) ?? false
      )
    }
  }, { cancelRefetch })
}

// Callers can inspect the outcome or opt into rejection when awaiting a request.
function outcome<T>(promise: Promise<T>, abort: () => void) {
  return Object.assign(
    promise.then(
      data => ({ data, error: undefined }),
      (error: ApiError) => ({ error, data: undefined })
    ),
    { unwrap: () => promise, abort }
  )
}

export function endpointKey<A>(name: string, arg: A) {
  return [name, arg] as const
}

export function queryEndpoint<T, A>(name: string, endpoint: Endpoint<T, A>) {
  const key = (arg: A) => endpointKey(name, arg)
  const options = (arg: A) => ({
    queryKey: key(arg),
    staleTime: endpoint.staleTime ?? Infinity,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      request<T>(endpoint.query(arg), signal),
    meta: { tags: resolveTags(endpoint.providesTags, arg) },
    gcTime: (endpoint.keepUnusedDataFor ?? 3600) * 1000
  })
  function fetchData(arg: A, preferCache = false) {
    return queryClient.fetchQuery({
      ...options(arg),
      staleTime: preferCache ? (endpoint.staleTime ?? Infinity) : 0
    })
  }
  function useRead(arg: A, opts: Options<T> = {}) {
    const enabled = !opts.skip
    const interval = opts.pollingInterval
    const result = useQuery<T, ApiError>(
      {
        ...(enabled
          ? options(arg)
          : {
              queryKey: [name, 'disabled', null],
              queryFn: async () => {
                throw Error('未启用查询')
              }
            }),
        enabled,
        refetchOnMount: opts.refetchOnMountOrArgChange ? 'always' : true,
        refetchInterval:
          typeof interval === 'function'
            ? query => interval(query.state.data) || false
            : interval || false
      },
      queryClient
    )
    const reload = result.refetch
    const activeArg = useRef(arg)
    useLayoutEffect(() => {
      activeArg.current = arg
    }, [arg])
    const refetch = useCallback(() => {
      const requested = activeArg.current
      return outcome(
        reload({ throwOnError: true }).then(r => r.data as T),
        () => {
          void queryClient.cancelQueries({
            queryKey: key(requested),
            exact: true
          })
        }
      )
    }, [reload])
    return {
      ...result,
      error: result.error ?? undefined,
      currentData: result.data,
      isUninitialized: !enabled,
      refetch
    }
  }
  function useLazy() {
    const [selection, setSelection] = useState<{ arg: A }>()
    const result = useRead(selection?.arg as A, { skip: !selection })
    const trigger = useCallback((arg: A, preferCache = false) => {
      setSelection({ arg })
      return outcome(fetchData(arg, preferCache), () => {
        void queryClient.cancelQueries({ queryKey: key(arg), exact: true })
      })
    }, [])
    return [trigger, { ...result, originalArgs: selection?.arg }] as const
  }
  return {
    key,
    options,
    useRead,
    useLazy,
    fetch: fetchData,
    set: (arg: A, value: T) =>
      queryClient.setQueryData<T>(key(arg), () => value)
  }
}

export function mutationEndpoint<T, A>(name: string, endpoint: Endpoint<T, A>) {
  async function execute(arg: A, signal?: AbortSignal) {
    try {
      const result = await request<T>(endpoint.query(arg), signal)
      endpoint.onSuccess?.(result)
      invalidate(resolveTags(endpoint.invalidatesTags, arg, result))
      return result
    } catch (error) {
      invalidate(
        resolveTags(endpoint.invalidatesTags, arg, undefined, error as ApiError)
      )
      throw error
    }
  }
  function useWrite() {
    const mutation = useMutation<T, ApiError, { arg: A; signal: AbortSignal }>(
      {
        mutationKey: [name],
        mutationFn: ({ arg, signal }) => execute(arg, signal)
      },
      queryClient
    )
    const mutate = mutation.mutateAsync
    const run = useCallback(
      (arg: A) => {
        const controller = new AbortController()
        return outcome(mutate({ arg, signal: controller.signal }), () =>
          controller.abort()
        )
      },
      [mutate]
    )
    return [
      run,
      {
        ...mutation,
        error: mutation.error ?? undefined,
        isLoading: mutation.isPending,
        isUninitialized: mutation.isIdle
      }
    ] as const
  }
  return { useWrite, execute }
}
