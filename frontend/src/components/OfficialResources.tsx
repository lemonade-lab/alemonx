import { Button } from './Button'
import { NativeSelect } from './ui/fields'
import { Check, ChevronRight } from './icons'
import { RefreshButton } from './RefreshButton'
import { resourceTarget, findResource, factFor } from '../lib/officialResources'
import { useState, type ReactNode } from 'react'
import { DeferredMarkdown } from './DeferredMarkdown'
import {
  useCatalogQuery,
  useResourceOptionsQuery,
  useMarketResourceQuery,
  useRobotRuntimeQuery,
  usePackageInventoryQuery,
  type MarketResource
} from '../store/workspaceApi'

export function OfficialExtensionChoices({
  label,
  selected,
  onSelect
}: {
  label: string
  selected: string[]
  onSelect: (resource: MarketResource) => void
}) {
  const { data, isFetching, error, refetch } = useResourceOptionsQuery(
    'connector,js-plugin'
  )
  const [expanded, setExpanded] = useState<string | null>(null)
  const resources = data?.data ?? []
  const [expandedType, setExpandedType] = useState<string | null>(null)
  const { currentData: categories, isFetching: loadingTypes } = useCatalogQuery(
    expanded === 'connections' ? 'environment' : 'modules',
    { skip: !expanded }
  )
  const connectors = resources.filter(item => item.type === 'connector')
  const plugins = resources.filter(item => item.type !== 'connector')
  const types = (categories ?? []).filter(
    category => category.id && category.title !== '全部'
  )

  const choices = (items: MarketResource[]) => (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-1 border-t border-(--theme-border-default) p-2">
      {items.map(resource => {
        const active = selected.includes(resource.id)
        const name =
          resource.name === resource.packageName
            ? resource.description || resource.name
            : resource.name
        return (
          <button
            type="button"
            key={resource.id}
            className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-(--theme-surface-hover) disabled:opacity-50 aria-pressed:bg-(--theme-accent-soft) aria-pressed:text-(--theme-accent-text)"
            aria-pressed={active}
            disabled={!resourceTarget(resource)}
            onClick={() => onSelect(resource)}
          >
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded border border-current"
            >
              {active && <Check className="size-3.5" />}
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
          </button>
        )
      })}
    </div>
  )

  const group = (
    id: string,
    title: string,
    items: MarketResource[],
    nested = false
  ): ReactNode => {
    if (!items.length) return null
    const open = (nested ? expandedType : expanded) === id
    const toggle = () => {
      if (nested) return setExpandedType(open ? null : id)
      setExpandedType(null)
      setExpanded(open ? null : id)
    }
    const count = items.filter(item => selected.includes(item.id)).length
    return (
      <div
        key={id}
        className={
          nested
            ? 'min-w-0 border-t border-(--theme-border-subtle)'
            : 'min-w-0 overflow-hidden rounded-xl border border-(--theme-border-default) bg-(--theme-surface-panel)'
        }
      >
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-3 text-sm hover:bg-(--theme-surface-hover) focus-visible:outline-offset-[-2px]"
          aria-expanded={open}
          onClick={toggle}
        >
          <ChevronRight
            aria-hidden="true"
            className={open ? 'size-4 rotate-90' : 'size-4'}
          />
          <span
            className={
              nested
                ? 'min-w-0 text-left font-medium [overflow-wrap:anywhere]'
                : 'font-bold'
            }
          >
            {title}
          </span>
          <span className="shrink-0 text-xs text-(--theme-text-muted)">
            {items.length} 个
          </span>
          <span
            className={
              count
                ? 'ml-auto shrink-0 text-xs text-(--theme-accent-text)'
                : 'ml-auto shrink-0 text-xs text-(--theme-text-muted)'
            }
          >
            {count ? `已选 ${count} 个` : '未选择'}
          </span>
        </button>
        {open &&
          (!nested ? (
            <div className="pl-4">
              {loadingTypes && !categories ? (
                <p role="status" className="py-2 text-xs">
                  正在读取分类…
                </p>
              ) : (
                <>
                  {types.map(({ id, title }) =>
                    group(
                      id,
                      title,
                      items.filter(item => item.subtype === id),
                      true
                    )
                  )}
                  {group(
                    'other',
                    id === 'connections' ? '其他连接' : '其他插件',
                    items.filter(
                      item =>
                        !types.some(category => category.id === item.subtype)
                    ),
                    true
                  )}
                </>
              )}
            </div>
          ) : (
            choices(items)
          ))}
      </div>
    )
  }

  return (
    <div
      className="grid min-w-0 gap-2.5 text-left"
      role="group"
      aria-label={label}
    >
      {error ? (
        <p role="alert" className="text-xs">
          扩展选项暂时无法读取。
          <RefreshButton label="重试" onClick={() => void refetch()} />
        </p>
      ) : isFetching ? (
        <p role="status" className="text-xs">
          正在读取扩展选项…
        </p>
      ) : !resources.length ? (
        <p className="text-sm">暂无可选扩展包</p>
      ) : (
        <>
          {group('connections', '平台连接', connectors)}
          {group('plugins', '功能插件', plugins)}
        </>
      )}
    </div>
  )
}

export function OfficialDependencyOptions({ id }: { id: string }) {
  const { data } = useResourceOptionsQuery('connector,js-plugin')
  const options = new Map<string, NonNullable<typeof data>['data'][number]>()
  for (const item of data?.data ?? []) {
    if (
      item.installMode !== 'npm' ||
      !item.packageName ||
      !resourceTarget(item)
    )
      continue
    if (!options.has(item.packageName)) options.set(item.packageName, item)
  }
  return (
    <datalist id={id}>
      {[...options.values()].map(item => (
        <option key={item.id} value={item.packageName}>
          {item.name === item.packageName ? item.description : item.name}
        </option>
      ))}
    </datalist>
  )
}

export function ResourceDocument({ id }: { id: string }) {
  const { data, isFetching, error, refetch } = useMarketResourceQuery(id)
  return (
    <div className="grid gap-2 text-sm">
      {isFetching ? (
        <p role="status">正在读取平台文档…</p>
      ) : error ? (
        <p role="alert">
          文档读取失败。
          <RefreshButton label="重试" onClick={() => void refetch()} />
        </p>
      ) : (
        <article className="markdown-page" aria-label="平台文档" tabIndex={0}>
          <DeferredMarkdown
            options={{
              disableParsingRawHTML: true,
              overrides: {
                a: { props: { target: '_blank', rel: 'noreferrer', 'aria-description':'在新标签页打开', title:'在新标签页打开' } },
                pre:{props:{tabIndex:0,'aria-label':'示例代码',className:'overflow-auto select-text'}}
              }
            }}
          >
            {data?.data.markdown || '平台暂未提供正文。'}
          </DeferredMarkdown>
        </article>
      )}
    </div>
  )
}
export function OfficialResourceInfo({
  name,
  repository
}: {
  name: string
  repository?: string
}) {
  const [open, setOpen] = useState(false)
  const { data } = useResourceOptionsQuery('connector,js-plugin')
  const item = findResource(data?.data ?? [], name, repository)
  if (!item) return null
  return (
    <div className="grid gap-2 text-xs">
      <Button variant="ghost" size="inherit"
        type="button"
        className="w-fit"
        onClick={() => setOpen(!open)}
      >
        {open ? '收起官方文档' : '官方文档'}
      </Button>
      {open && <ResourceDocument id={item.id} />}
    </div>
  )
}

// One selector serves local logins and official install candidates.
export function ConnectionCatalog({
  root,
  busy,
  onInstall,
  onLogin,
  value,
  label = '登录连接',
  onClear,
  onCustom,
  onPending
}: {
  root: string
  busy?: boolean
  value?: string
  label?: string
  onInstall: (action: string, target: string) => Promise<boolean>
  onLogin: (login: string, pkg: string, platformValue?: string) => void
  onClear?: () => void
  onCustom?: () => void
  onPending?: () => void
}) {
  const [pending, setPending] = useState<MarketResource | null>(null)
  const [localValue, setLocalValue] = useState('')
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const { data: catalog, error: catalogError } =
    useResourceOptionsQuery('connector')
  const { data: runtime, refetch } = useRobotRuntimeQuery(root, { skip: !root })
  const { data: inventory, refetch: refetchInventory } =
    usePackageInventoryQuery(root, { skip: !root })
  const platforms = (runtime?.platforms ?? []).filter(item => item.installed)
  const candidates = (catalog?.data ?? []).filter(
    resource =>
      !platforms.some(
        platform =>
          platform.package ===
          (factFor(resource, inventory?.items ?? [])?.name ??
            resource.packageName)
      )
  )
  const selectLogin = (
    platform: NonNullable<typeof runtime>['platforms'][number]
  ) => {
    setPending(null)
    setLocalValue(platform.id)
    onLogin(platform.id, platform.package, platform.platformValue)
  }
  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-xs font-semibold text-slate-600">
        {label}
        <NativeSelect
          aria-label={label}
          disabled={busy || working}
          value={pending ? `resource:${pending.id}` : (value ?? localValue)}
          onChange={event => {
            const next = event.target.value
            setMessage('')
            setPending(null)
            setLocalValue(next)
            if (!next) {
              onClear?.()
              return
            }
            if (next === '__custom__') {
              onCustom?.()
              return
            }
            const platform = platforms.find(item => item.id === next)
            if (platform) {
              selectLogin(platform)
              return
            }
            const resource = candidates.find(
              item => `resource:${item.id}` === next
            )
            if (resource) {
              setPending(resource)
              onPending?.()
            }
          }}
        >
          <option value="">不选择</option>
          {onCustom && <option value="__custom__">自由输入</option>}
          {platforms.map(platform => (
            <option key={platform.id} value={platform.id}>
              {platform.label} · {platform.id}
            </option>
          ))}
          {candidates.map(resource => (
            <option
              key={resource.id}
              value={`resource:${resource.id}`}
              disabled={!resourceTarget(resource)}
            >
              {resource.name === resource.packageName
                ? resource.description || resource.name
                : resource.name}{' '}
              · 需安装
            </option>
          ))}
          {value &&
            value !== '__pending__' &&
            value !== '__custom__' &&
            !platforms.some(item => item.id === value) && (
              <option value={value}>{value}</option>
            )}
        </NativeSelect>
      </label>
      {catalogError && (
        <small className="text-(--theme-text-secondary)">
          官方选项暂时无法读取，仍可选择本地连接。
        </small>
      )}
      {pending && (
        <Button variant="secondary" size="inherit"
          type="button"
          className="w-fit"
          disabled={busy || working}
          onClick={() => {
            setWorking(true)
            setMessage('')
            void (async () => {
              try {
                if (
                  !(await onInstall(
                    'install-connection',
                    resourceTarget(pending)
                  ))
                ) {
                  setMessage('安装未完成，请查看操作记录。')
                  return
                }
                const facts = await refetchInventory().unwrap()
                const installed = factFor(pending, facts.items)
                const fresh = await refetch().unwrap()
                const choices = fresh.platforms.filter(
                  item =>
                    item.installed &&
                    item.package === (installed?.name ?? pending.packageName)
                )
                if (choices.length === 1) selectLogin(choices[0])
                else {
                  setPending(null)
                  setLocalValue('')
                  onClear?.()
                  setMessage(
                    choices.length
                      ? '请在选项中选择此连接包的登录入口。'
                      : '未读取到登录声明，可使用自由输入。'
                  )
                }
              } catch {
                setMessage('安装未完成，请查看操作记录。')
              } finally {
                setWorking(false)
              }
            })()
          }}
        >
          {working ? '安装中…' : '安装连接包'}
        </Button>
      )}
      {message && (
        <p role="status" className="m-0 text-xs">
          {message}
        </p>
      )}
    </div>
  )
}
