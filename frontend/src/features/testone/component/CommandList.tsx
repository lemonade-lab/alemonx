import { PAGE_SIZE, useCommandPage } from '../core/useCommandPage'
import {
  CloseCircleIcon,
  FieldTimeIcon,
  SearchIcon
} from '../../../components/icons'
import { Command } from '@testone/typing'
import CommandItem from './CommandItem'
import PopoverBox from '../ui/PopoverBox'

interface Props {
  commands: Command[]
  onCommandSelect: (command: Command) => void
  onTimer?: () => void
  onClose?: () => void
  open: boolean
}

const CommandList = ({
  commands = [],
  onCommandSelect,
  onTimer,
  onClose,
  open
}: Props) => {
  const {
    page,
    setPage,
    search,
    setSearch,
    filtered,
    totalPages,
    pageCommands
  } = useCommandPage(commands)

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    setPage(Math.max(0, page - 1))
  }

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    setPage(Math.min(totalPages - 1, page + 1))
  }

  if (!open || commands.length === 0) return null

  const hasPagination = filtered.length > PAGE_SIZE
  const listMaxHeightClass = hasPagination ? 'max-h-40' : 'max-h-48' // 40=>10rem, 48=>12rem

  return (
    <PopoverBox open={open} onClose={onClose} className="w-56">
      <div className="flex justify-between text-xs text-[var(--descriptionForeground)] border-b border-[var(--dropdown-border)] p-1">
        <div className="flex items-center gap-1">
          <span>指令列表</span>
          {commands.length > PAGE_SIZE && (
            <span className="opacity-70">
              {filtered.length}/{commands.length}
            </span>
          )}
        </div>
        <div className="flex gap-2 items-center">
          <div
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation()
              e.preventDefault()
              onTimer?.()
            }}
          >
            <FieldTimeIcon />
          </div>
          <div
            onClick={e => {
              e.stopPropagation()
              e.preventDefault()
              onClose?.()
            }}
            className="cursor-pointer"
          >
            <CloseCircleIcon />
          </div>
        </div>
      </div>
      {/* 搜索框 */}
      <div className="flex items-center gap-1 px-1 py-0.5 border-b border-[var(--dropdown-border)]">
        <SearchIcon className="text-[var(--descriptionForeground)] text-xs" />
        <input
          className="flex-1 bg-transparent outline-none text-xs text-[var(--foreground)]"
          aria-label="搜索指令"
          placeholder="搜索指令..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          onClick={e => e.stopPropagation()}
          onKeyDown={e => {
            if (e.key !== 'Escape') e.stopPropagation()
          }}
        />
      </div>
      <div className="shadow-inner rounded-md py-1 flex flex-col">
        <div
          className={`overflow-y-auto scrollbar ${listMaxHeightClass} flex-1`}
        >
          {pageCommands.map((command, index) => (
            <CommandItem
              key={(command as any).id ?? `${page}-${index}`}
              command={command}
              onCommandSelect={c => {
                onCommandSelect(c)
                onClose?.()
              }}
            />
          ))}
        </div>
        {hasPagination && (
          <div className="flex items-center justify-center gap-2 pt-1 border-t border-[var(--dropdown-border)] mt-1 text-xs select-none">
            <button
              className="px-1 rounded hover:bg-[var(--dropdown-border)] disabled:opacity-30"
              disabled={page === 0}
              onClick={handlePrev}
            >
              上一页
            </button>
            <span>
              {page + 1}/{totalPages}
            </span>
            <button
              className="px-1 rounded hover:bg-[var(--dropdown-border)] disabled:opacity-30"
              disabled={page + 1 >= totalPages}
              onClick={handleNext}
            >
              下一页
            </button>
          </div>
        )}
        {filtered.length === 0 && search.trim() && (
          <div className="text-xs text-center text-[var(--descriptionForeground)] py-2">
            <span role="status">未找到匹配指令</span>
            <button
              type="button"
              className="ml-2 underline"
              onClick={event => {
                setSearch('')
                event.currentTarget
                  .closest('[role="dialog"]')
                  ?.querySelector('input')
                  ?.focus()
              }}
            >
              清除搜索
            </button>
          </div>
        )}
      </div>
    </PopoverBox>
  )
}

export default CommandList
