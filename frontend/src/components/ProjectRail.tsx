import { ImportRobot } from './RobotMaintenance'
import { RobotDirectoryTree } from './RobotDirectoryTree'
import { useState, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import cn from 'classnames'
import { GitBranch, Plus } from './icons'
import { useIsMobileViewport } from '../hooks/useIsMobileViewport'
import { ProjectItem } from './ProjectItem'
import { type Project } from './dashboardProjectUtils'

export function ProjectRail({
  projects,
  activeID,
  onAdd,
  onClone,
  onSelect,
  onOpenDSH,
  onRemove,
  onPinProject,
  onReorderProject
}: {
  projects: Project[]
  activeID: string
  onAdd: () => void
  onClone: () => void
  onSelect: (id: string) => void
  onOpenDSH: (id: string) => void
  onRemove: (id: string) => void
  onPinProject: (id: string) => void
  onReorderProject: (sourceID: string, targetID: string) => void
}) {
  const [draggingProjectID, setDraggingProjectID] = useState<
    string | null
  >(null)
  const [dragTargetID, setDragTargetID] = useState<string | null>(null)
  const longPressTimer = useRef<number | null>(null)
  const ignoreProjectSelect = useRef(false)
  const isMobile = useIsMobileViewport()
  const clearLongPress = () => {
    if (longPressTimer.current === null) return
    window.clearTimeout(longPressTimer.current)
    longPressTimer.current = null
  }
  const startProjectDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
    projectID: string
  ) => {
    if (event.button !== 0) return
    clearLongPress()
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null
      ignoreProjectSelect.current = true
      setDraggingProjectID(projectID)
      setDragTargetID(projectID)
    }, 380)
  }
  const finishProjectDrag = () => {
    clearLongPress()
    if (draggingProjectID && dragTargetID && draggingProjectID !== dragTargetID)
      onReorderProject(draggingProjectID, dragTargetID)
    if (draggingProjectID) {
      setDraggingProjectID(null)
      setDragTargetID(null)
      window.setTimeout(() => {
        ignoreProjectSelect.current = false
      }, 0)
    }
  }
  const robotActions = (
    <div className="flex items-center gap-0.5">
      <ImportRobot />
      <button
        className="inline-flex size-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-300"
        onClick={onClone}
        aria-label="从 Git 克隆机器人"
        title="从 Git 克隆机器人"
      >
        <GitBranch className="size-3.5" />
      </button>
      <button
        className="inline-flex size-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-300"
        onClick={onAdd}
        aria-label="添加本地机器人目录"
        title="添加本地机器人目录"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  )
  const robotList = (
    <div
      className={cn(
        'px-2 pb-2',
        !isMobile && 'min-h-0 flex-1 overflow-auto overscroll-contain'
      )}
      onPointerUp={finishProjectDrag}
      onPointerCancel={finishProjectDrag}
    >
      {projects.length > 0 && (
        <RobotDirectoryTree
          robots={projects}
          renderRobot={project => (
            <ProjectItem
              active={project.id === activeID}
              dragging={project.id === draggingProjectID}
              dragTarget={
                project.id === dragTargetID && project.id !== draggingProjectID
              }
              project={project}
              onSelect={id => {
                if (!ignoreProjectSelect.current) onSelect(id)
              }}
              onOpenDSH={onOpenDSH}
              onRemove={onRemove}
              onPin={onPinProject}
              onDragStart={startProjectDrag}
              onDragTarget={id => {
                if (draggingProjectID && id !== draggingProjectID)
                  setDragTargetID(id)
              }}
            />
          )}
        />
      )}
      {!projects.length && (
        <p className="px-2 py-4 text-center text-xs text-slate-400">
          添加机器人目录开始管理
        </p>
      )}
    </div>
  )
  return (
    <aside className="project-rail flex min-h-0 min-w-0 flex-col border-r border-slate-200">
      <section className={cn('flex min-h-0 flex-col', !isMobile && 'flex-1')}>
        <header
          className={cn(
            'flex min-h-9 items-center px-2.5 py-1.5',
            isMobile ? 'justify-end' : 'justify-between'
          )}
        >
          {!isMobile && (
            <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              机器人
              <span className="ml-1.5 text-slate-300 dark:text-slate-600">
                {projects.length}
              </span>
            </span>
          )}
          {robotActions}
        </header>
        {robotList}
      </section>
    </aside>
  )
}
