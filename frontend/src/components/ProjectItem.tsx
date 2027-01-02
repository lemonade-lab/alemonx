import { navigateMenu } from './ui/menuNavigation'
import {
  useState,
  useEffect,
  useId,
  useRef,
  type PointerEvent as ReactPointerEvent
} from 'react'
import cn from 'classnames'
import { Bot, FolderGit2, MoreVertical, Pin, Trash2 } from './icons'
import { Button } from './Button'
import { MessageSquare as DSHChatIcon } from './icons'
import { useViewportPopoverPosition } from '../hooks/useViewportPopoverPosition'
import { useLazyRobotProjectQuery } from '../store/workspaceApi'
import { type Project } from './dashboardProjectUtils'

export function ProjectItem({
  project,
  active,
  dragging,
  dragTarget,
  onSelect,
  onOpenDSH,
  onRemove,
  onPin,
  onDragStart,
  onDragTarget
}: {
  project: Project
  active: boolean
  dragging: boolean
  dragTarget: boolean
  onSelect: (id: string) => void
  onOpenDSH: (id: string) => void
  onRemove: (id: string) => void
  onPin: (id: string) => void
  onDragStart: (
    event: ReactPointerEvent<HTMLButtonElement>,
    projectID: string
  ) => void
  onDragTarget: (projectID: string) => void
}) {
  const [validate, { data }] = useLazyRobotProjectQuery()
  const [moreOpen, setMoreOpen] = useState(false)
  const [projectMenu, setProjectMenu] = useState<{
    x: number
    y: number
  } | null>(null)
  const moreRef = useRef<HTMLDivElement | null>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  const moreMenuStyle = useViewportPopoverPosition({
    anchor: null,
    anchorRef: moreButtonRef,
    open: moreOpen,
    popoverRef: moreMenuRef,
    align: 'end',
    gap: 4,
    gutter: 8
  })
  const projectMenuRef = useRef<HTMLDivElement | null>(null)
  const projectButtonRef = useRef<HTMLButtonElement>(null)
  const moreMenuId = useId()
  const projectMenuStyle = useViewportPopoverPosition({
    anchor: projectMenu
      ? new DOMRect(projectMenu.x, projectMenu.y, 0, 0)
      : null,
    open: Boolean(projectMenu),
    popoverRef: projectMenuRef
  })
  useEffect(() => {
    void validate(project.path)
  }, [project.path, validate])
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) {
        setMoreOpen(false)
      }
      if (
        projectMenuRef.current &&
        !projectMenuRef.current.contains(event.target as Node)
      ) {
        setProjectMenu(null)
      }
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [setMoreOpen, setProjectMenu])
  useEffect(() => {
    if (projectMenu)
      projectMenuRef.current
        ?.querySelector('button')
        ?.focus({ preventScroll: true })
  }, [projectMenu])
  const invalid = data?.valid === false
  function projectActions(close: () => void) {
    return (
      <>
        <button
          type="button"
          className="workbench-action-item"
          onClick={() => {
            close()
            onPin(project.id)
          }}
        >
          <Pin className="size-4 shrink-0" aria-hidden="true" />
          {project.pinned ? '取消置顶' : '置顶'}
        </button>
        <button
          type="button"
          className="workbench-action-item"
          data-destructive
          onClick={() => {
            close()
            onRemove(project.id)
          }}
        >
          <Trash2 className="size-4 shrink-0" aria-hidden="true" />
          移除
        </button>
      </>
    )
  }
  return (
    <article
      className={cn(
        'workspace-project-item group relative rounded-lg transition-colors',
        dragging && 'workspace-project-dragging',
        dragTarget && 'workspace-project-drop-target',
        active
          ? invalid
            ? 'workspace-project-invalid'
            : 'workspace-project-active'
          : 'hover:bg-slate-200/40 dark:hover:bg-slate-800/40',
        invalid ? 'bg-amber-50 dark:bg-amber-950/20' : ''
      )}
    >
      <button
        ref={projectButtonRef}
        className="flex w-full min-w-0 items-center gap-2 pr-17 text-left"
        aria-current={active ? 'page' : undefined}
        onClick={() => onSelect(project.id)}
        onPointerDown={event => onDragStart(event, project.id)}
        onPointerEnter={() => onDragTarget(project.id)}
        onContextMenu={event => {
          event.preventDefault()
          setMoreOpen(false)
          setProjectMenu({ x: event.clientX, y: event.clientY })
        }}
        title={invalid ? data.error || project.path : project.path}
      >
        <FolderGit2
          aria-hidden="true"
          className={cn(
            'size-3.5 shrink-0',
            invalid ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'
          )}
        />
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-xs font-semibold',
            invalid
              ? 'text-amber-700 dark:text-amber-400'
              : active
                ? 'font-medium text-(--theme-accent-text)'
                : 'text-slate-700 dark:text-slate-300'
          )}
        >
          {project.name}
        </span>
      </button>
      <div className="absolute right-1.5 top-2 flex items-center gap-0.5">
        <Button
          variant="icon"
          className="size-7! bg-transparent! hover:bg-(--theme-surface-hover)!"
          aria-label={`在 DSH 中打开 ${project.name}`}
          title="在 DSH 中打开"
          onClick={() => onOpenDSH(project.id)}
        >
          <DSHChatIcon className="size-3.5" />
        </Button>
        <div
          ref={moreRef}
          onKeyDown={event => {
            if (!moreOpen || event.key !== 'Escape') return
            event.preventDefault()
            event.stopPropagation()
            setMoreOpen(false)
            moreButtonRef.current?.focus()
          }}
        >
          <Button variant="icon" size="inherit"
            ref={moreButtonRef}
            type="button"
            className="workbench-menu-trigger size-7 p-0"
            onClick={() => setMoreOpen(value => !value)}
            aria-expanded={moreOpen}
            aria-controls={moreOpen ? moreMenuId : undefined}
            aria-label={`${project.name} 的更多操作`}
            title="更多操作"
          >
            <MoreVertical className="size-3.5" aria-hidden="true" />
          </Button>
          {moreOpen && (
            <div
              ref={moreMenuRef}
              id={moreMenuId}
              className="workbench-tools-menu workbench-side-submenu fixed [--workbench-menu-layer:200]"
              style={moreMenuStyle}
              role="menu"
              onKeyDown={navigateMenu}
              aria-label={`${project.name} 的更多操作`}
            >
              {projectActions(() => {
                setMoreOpen(false)
                moreButtonRef.current?.focus({ preventScroll: true })
              })}
            </div>
          )}
        </div>
      </div>
      {projectMenu && (
        <div
          ref={projectMenuRef}
          className="workbench-tools-menu workbench-side-submenu fixed [--workbench-menu-layer:200]"
          style={projectMenuStyle}
          role="menu"
          aria-label={`${project.name} 的操作`}
          onKeyDown={event => {
            navigateMenu(event)
            if (event.key !== 'Escape') return
            event.preventDefault()
            event.stopPropagation()
            setProjectMenu(null)
            projectButtonRef.current?.focus({ preventScroll: true })
          }}
        >
          <button
            type="button"
            className="workbench-action-item"
            onClick={() => {
              onSelect(project.id)
              setProjectMenu(null)
            }}
          >
            <Bot className="size-4 shrink-0" aria-hidden="true" />
            打开
          </button>
          {projectActions(() => setProjectMenu(null))}
        </div>
      )}
    </article>
  )
}
