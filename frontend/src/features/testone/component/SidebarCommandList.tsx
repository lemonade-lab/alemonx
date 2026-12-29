import { PAGE_SIZE, useCommandPage } from '../core/useCommandPage'
import { SearchIcon } from '../../../components/icons'
import { Command } from '@testone/typing'
import CommandItem from './CommandItem'

/**
 * 侧栏指令列表（带搜索和分页, 每页50）
 */

export default function SidebarCommandList({
  commands = [],
  onCommandSelect
}: {
  commands: Command[]
  onCommandSelect: (c: Command) => void
}) {
  const {
    page,
    setPage,
    search,
    setSearch,
    filtered,
    totalPages,
    pageCommands
  } = useCommandPage(commands)

  const handlePrev = () => {
    setPage(Math.max(0, page - 1))
  }

  const handleNext = () => {
    setPage(Math.min(totalPages - 1, page + 1))
  }

  if (!commands || commands.length === 0) {
    return (
      <div className="flex-col overflow-y-auto scrollbar mt-2 rounded-md gradient-border p-2 text-xs opacity-70">
        暂无指令
      </div>
    )
  }

  const hasPagination = filtered.length > PAGE_SIZE

  return (
    <div className="flex flex-col mt-2 rounded-md gradient-border p-1 text-xs overflow-hidden">
      {/* 搜索框 */}
      <div className="flex items-center gap-1 px-1 py-0.5 border-b border-[var(--dropdown-border)]">
        <SearchIcon className="text-[var(--descriptionForeground)]" />
        <input
          className="flex-1 bg-transparent outline-none text-[var(--foreground)]"
          aria-label="搜索侧栏指令"
          placeholder="搜索指令..."
          value={search}
          onChange={e => {
            setSearch(e.target.value)
          }}
        />
      </div>
      <div className="overflow-y-auto scrollbar flex-1">
        {pageCommands.map((command, index) => (
          <CommandItem
            key={(command as any).id ?? `${page}-${index}`}
            command={command}
            onCommandSelect={onCommandSelect}
          />
        ))}
      </div>
      {filtered.length === 0 && search.trim() && (
        <div className="text-center text-[var(--descriptionForeground)] py-2">
          <span role="status">未找到匹配指令</span>
          <button
            type="button"
            className="ml-2 underline"
            onClick={event => {
              setSearch('')
              event.currentTarget.parentElement?.parentElement
                ?.querySelector('input')
                ?.focus()
            }}
          >
            清除搜索
          </button>
        </div>
      )}
      {hasPagination && (
        <div className="flex items-center justify-center gap-2 pt-1 border-t border-[var(--dropdown-border)] mt-1 select-none">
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
    </div>
  )
}
