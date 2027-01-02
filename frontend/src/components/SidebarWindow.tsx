import {
  createContext,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { createPortal } from 'react-dom'
import { DesktopWindow, type DesktopWindowProps } from './DesktopWindow'
import { useNavigationState } from '../hooks/useNavigationState'

export type SidebarWindowItem<ID extends string> = {
  id: ID
  label: string
  compactLabel?: string
  icon: ComponentType<{ className?: string }>
  children?: readonly Omit<SidebarWindowItem<ID>, 'children'>[]
}

function RailLabel({
  item
}: {
  item: { label: string; compactLabel?: string }
}) {
  if (!item.compactLabel) return <span>{item.label}</span>
  return (
    <>
      <span data-rail-full>{item.label}</span>
      <span data-rail-short aria-hidden="true">
        {item.compactLabel}
      </span>
    </>
  )
}

type SidebarWindowProps<ID extends string> = Omit<
  DesktopWindowProps,
  'children'
> & {
  activeItem?: ID
  children: ReactNode
  items?: readonly SidebarWindowItem<ID>[]
  onActiveItemChange?: (item: ID) => void
  sidebarAriaLabel: string
  sidebarContent?: ReactNode
  sidebarFooter?: ReactNode
  bodyClassName?: string
}

const SidebarWindowActionsContext = createContext<HTMLElement | null>(null)
const SidebarWindowSectionNavContext = createContext<HTMLElement | null>(null)

/** Renders a page-level persistent action into its enclosing side rail. */
export function SidebarWindowActions({ children }: { children: ReactNode }) {
  const target = useContext(SidebarWindowActionsContext)
  return target ? createPortal(children, target, 'page-actions') : null
}

/** Renders page-specific sections immediately below the side-rail heading. */
export function SidebarWindowSectionNav({ children }: { children: ReactNode }) {
  const target = useContext(SidebarWindowSectionNavContext)
  return target ? createPortal(children, target, 'section-navigation') : null
}

/**
 * A desktop window with a compact navigation rail. It owns the layout and
 * keyboard navigation, while callers provide the items and panel content.
 */
export function SidebarWindow<ID extends string>({
  activeItem,
  bodyClassName = '',
  children,
  items,
  onActiveItemChange,
  sidebarAriaLabel,
  sidebarContent,
  sidebarFooter,
  ...windowProps
}: SidebarWindowProps<ID>) {
  const [actionsTarget, setActionsTarget] = useState<HTMLElement | null>(null)
  const [sectionNavTarget, setSectionNavTarget] = useState<HTMLElement | null>(
    null
  )
  const rail = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (
      !windowProps.open ||
      windowProps.minimized ||
      typeof ResizeObserver === 'undefined'
    )
      return
    const list = rail.current
    if (!list) return
    const reveal = () => {
      const selected =
        list.querySelector<HTMLElement>(
          '[data-sidebar-window-subnav] [aria-selected="true"], [aria-current="page"]'
        ) ?? list.querySelector<HTMLElement>('[aria-selected="true"]')
      if (
        selected &&
        list.clientHeight &&
        list.scrollHeight > list.clientHeight
      )
        selected.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    const resize = new ResizeObserver(reveal)
    resize.observe(list)
    // Section buttons arrive through a portal, sometimes after a lazy page loads.
    const sections = new MutationObserver(reveal)
    if (sectionNavTarget)
      sections.observe(sectionNavTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-current']
      })
    reveal()
    return () => {
      resize.disconnect()
      sections.disconnect()
    }
  }, [activeItem, sectionNavTarget, windowProps.open, windowProps.minimized])
  const hasNavigation = Boolean(
    activeItem && items?.length && onActiveItemChange
  )
  const [visitedJSON, setVisitedJSON] = useNavigationState<string>(
    'sidebar.visited',
    [windowProps.id],
    '{}'
  )
  const visited = useMemo<Record<string, ID>>(() => {
    try {
      const saved = JSON.parse(visitedJSON) as Record<string, unknown>
      return Object.fromEntries(
        (items ?? []).flatMap(group => {
          const child = group.children?.find(
            item => item.id === saved?.[group.id]
          )
          return child ? [[group.id, child.id]] : []
        })
      )
    } catch {
      return {}
    }
  }, [items, visitedJSON])
  const activeGroup = items?.find(
    item =>
      item.id === activeItem ||
      item.children?.some(child => child.id === activeItem)
  )
  useEffect(() => {
    if (
      activeGroup?.children?.some(child => child.id === activeItem) &&
      activeItem &&
      visited[activeGroup.id] !== activeItem
    )
      setVisitedJSON(
        JSON.stringify({ ...visited, [activeGroup.id]: activeItem })
      )
  }, [activeGroup, activeItem, visited, setVisitedJSON])
  const panelID = hasNavigation
    ? `${windowProps.id}-panel-${activeItem}`
    : `${windowProps.id}-panel`
  const activate = (next: ID) => {
    const group = items?.find(item => item.id === next)
    const remembered = group?.children?.find(
      child => child.id === visited[next]
    )
    onActiveItemChange?.(remembered?.id ?? group?.children?.[0]?.id ?? next)
    window.requestAnimationFrame(() =>
      document.getElementById(`${windowProps.id}-tab-${next}`)?.focus()
    )
  }
  const handleKeyDown = (
    item: ID,
    event: KeyboardEvent<HTMLButtonElement>,
    navigation = items
  ) => {
    if (
      !navigation?.length ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.nativeEvent.isComposing
    )
      return
    const currentIndex = navigation.findIndex(
      candidate => candidate.id === item
    )
    const move = (offset: number) => {
      const nextIndex =
        (currentIndex + offset + navigation.length) % navigation.length
      activate(navigation[nextIndex].id)
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault()
      move(1)
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault()
      move(-1)
    }
    if (event.key === 'Home') {
      event.preventDefault()
      activate(navigation[0].id)
    }
    if (event.key === 'End') {
      event.preventDefault()
      activate(navigation[navigation.length - 1].id)
    }
  }

  return (
    <DesktopWindow {...windowProps}>
      <SidebarWindowActionsContext.Provider value={actionsTarget}>
        <SidebarWindowSectionNavContext.Provider value={sectionNavTarget}>
          <div
            className="grid h-full min-h-0 grid-cols-[176px_minmax(0,1fr)] bg-(--theme-surface-panel)"
            data-sidebar-window-shell
          >
            <aside
              className="flex flex-col gap-2 border-r border-(--theme-border-default) bg-(--theme-surface-raised) px-3 py-4.5"
              data-sidebar-window-sidebar
              aria-label={sidebarAriaLabel}
            >
              <div data-window-rail-links ref={rail} className="contents">
                {sidebarContent}
                <div
                  role="group"
                  aria-label="当前页面分区"
                  data-sidebar-window-section-nav
                  ref={setSectionNavTarget}
                />
                {hasNavigation && (
                  <div
                    className="grid gap-1"
                    data-sidebar-window-nav
                    role="tablist"
                    aria-orientation="vertical"
                    aria-label={sidebarAriaLabel}
                  >
                    {items?.map(item => {
                      const Icon = item.icon
                      const selected = item.id === activeGroup?.id
                      return (
                        <button
                          className={`flex min-h-9 items-center gap-2 rounded-lg border px-2.5 text-left text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--theme-accent) ${selected ? 'border-(--theme-accent-soft-border) bg-(--theme-accent-soft) text-(--theme-accent-text)' : 'border-transparent bg-transparent text-(--theme-text-secondary) hover:bg-(--theme-surface-hover) hover:text-(--theme-text-strong)'}`}
                          key={item.id}
                          id={`${windowProps.id}-tab-${item.id}`}
                          role="tab"
                          type="button"
                          aria-label={
                            item.compactLabel ? item.label : undefined
                          }
                          aria-selected={selected}
                          aria-controls={selected ? panelID : undefined}
                          tabIndex={selected ? 0 : -1}
                          onClick={() => activate(item.id)}
                          onKeyDown={event => handleKeyDown(item.id, event)}
                        >
                          <Icon className="size-4" />
                          <RailLabel item={item} />
                        </button>
                      )
                    })}
                  </div>
                )}
                {hasNavigation && activeGroup?.children?.length && (
                  <div
                    className="grid min-w-0 gap-1 border-t border-(--theme-border-default) pt-3"
                    data-sidebar-window-subnav
                    role="tablist"
                    aria-orientation="vertical"
                    aria-label={`${activeGroup.label}页面`}
                  >
                    <span
                      className="px-2.5 pb-1 text-xs text-(--theme-text-muted)"
                      role="presentation"
                    >
                      {activeGroup.label}
                    </span>
                    {activeGroup.children.map(item => {
                      const Icon = item.icon
                      const selected = item.id === activeItem
                      return (
                        <button
                          key={item.id}
                          id={`${windowProps.id}-tab-${item.id}`}
                          type="button"
                          role="tab"
                          aria-label={
                            item.compactLabel ? item.label : undefined
                          }
                          aria-selected={selected}
                          aria-controls={selected ? panelID : undefined}
                          tabIndex={selected ? 0 : -1}
                          onClick={() => activate(item.id)}
                          onKeyDown={event =>
                            handleKeyDown(item.id, event, activeGroup.children)
                          }
                          className={`flex min-h-9 items-center gap-2 rounded-lg border py-2 pr-2.5 pl-5 text-left text-xs transition focus-visible:outline-2 focus-visible:outline-(--theme-accent) ${selected ? 'border-(--theme-accent-soft-border) bg-(--theme-accent-soft) text-(--theme-accent-text)' : 'border-transparent text-(--theme-text-secondary) hover:bg-(--theme-surface-hover)'}`}
                        >
                          <Icon className="size-3.5" />
                          <RailLabel item={item} />
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
              <div
                className="mt-auto grid gap-1.5"
                data-sidebar-window-side-actions
              >
                <div
                  role="group"
                  aria-label="当前页面操作"
                  data-sidebar-window-actions
                  ref={setActionsTarget}
                />
                {sidebarFooter && (
                  <div data-sidebar-window-footer>{sidebarFooter}</div>
                )}
              </div>
            </aside>
            <section
              className="min-h-0 bg-(--theme-surface-panel)"
              id={panelID}
              role="tabpanel"
              aria-labelledby={
                hasNavigation
                  ? `${windowProps.id}-tab-${activeItem}`
                  : undefined
              }
              aria-label={hasNavigation ? undefined : windowProps.title}
            >
              <div
                className={`sidebar-window-body h-full min-h-0 overflow-auto ${bodyClassName}`}
                data-sidebar-window-body
              >
                {children}
              </div>
            </section>
          </div>
        </SidebarWindowSectionNavContext.Provider>
      </SidebarWindowActionsContext.Provider>
    </DesktopWindow>
  )
}
