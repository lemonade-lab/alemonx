import { navigateMenu } from './ui/menuNavigation'
import { Button } from './Button'
import { TextInput } from './ui/fields'
import { projectPath as formatProjectPath } from '../lib/projectPath'
import { RefreshButton } from './RefreshButton'
import { useState, useEffect, useRef, type MouseEvent } from 'react'
import cn from 'classnames'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Search,
  Trash2
} from './icons'
import { ConfirmDialog } from './ConfirmDialog'
import { GLOBAL_MODAL_Z_INDEX, Modal } from './Modal'
import { useViewportPopoverPosition } from '../hooks/useViewportPopoverPosition'

export function DirectoryPicker({
  open,
  title = '选择目录',
  destinationProject,
  multiple = true,
  priority = false,
  includeFiles = false,
  selectionMode = 'directory',
  extensions = '',
  onModeChange,
  onExtensionsChange,
  onClose,
  onSelect
}: {
  open: boolean
  title?: string
  destinationProject?: { name: string; destination: string }
  multiple?: boolean
  priority?: boolean
  includeFiles?: boolean
  selectionMode?: 'directory' | 'file' | 'extension'
  extensions?: string
  onModeChange?: (mode: 'directory' | 'file' | 'extension') => void
  onExtensionsChange?: (extensions: string) => void
  onClose: () => void
  onSelect: (paths: string[]) => void
}) {
  type Directory = { name: string; path: string }
  type File = { name: string; path: string }
  type DirectoryData = {
    path: string
    parent: string
    roots: string[]
    locations: Array<{
      name: string
      path: string
      kind: 'home' | 'disk' | 'volume' | 'workspace'
    }>
    directories: Directory[]
    files?: File[]
  }
  const [path, setPath] = useState(destinationProject?.destination ?? '')
  const [query, setQuery] = useState('')
  const [hidden, setHidden] = useState(false)
  const [data, setData] = useState<DirectoryData | null>(null)
  const [directoryError, setDirectoryError] = useState('')
  const [directoryReload, setDirectoryReload] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [history, setHistory] = useState<string[]>(path ? [path] : [])
  const [historyIndex, setHistoryIndex] = useState(path ? 0 : -1)
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    target?: Directory
  } | null>(null)
  const contextMenuRef = useRef<HTMLDivElement | null>(null)
  const lastDirectoryTapRef = useRef<{
    path: string
    timestamp: number
  } | null>(null)
  const openedDirectoryByTapRef = useRef(false)
  const contextMenuStyle = useViewportPopoverPosition({
    anchor: contextMenu
      ? new DOMRect(contextMenu.x, contextMenu.y, 0, 0)
      : null,
    open: Boolean(contextMenu),
    popoverRef: contextMenuRef
  })
  const [newFolderName, setNewFolderName] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Directory | null>(null)

  const visit = (nextPath: string) => {
    if (!nextPath || nextPath === path) return
    setPath(nextPath)
    setSelected([])
    setHistory(entries => {
      const next = [...entries.slice(0, historyIndex + 1), nextPath]
      setHistoryIndex(next.length - 1)
      return next
    })
  }
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const parameters = new URLSearchParams(
      path
        ? {
            path,
            hidden: String(hidden),
            files: String(includeFiles || selectionMode !== 'directory')
          }
        : {
            hidden: String(hidden),
            files: String(includeFiles || selectionMode !== 'directory')
          }
    )
    void fetch(`/api/v1/directories?${parameters}`, {
      signal: controller.signal
    })
      .then(async response => {
        const body = await response.text()
        if (!response.ok) {
          try {
            const payload = JSON.parse(body) as { error?: string }
            throw new Error(payload.error || '目录无法读取。')
          } catch (reason) {
            if (reason instanceof Error) throw reason
            throw new Error('目录无法读取。')
          }
        }
        return JSON.parse(body) as DirectoryData
      })
      .then(result => {
        setData(result)
        setDirectoryError('')
        if (!path) {
          setPath(result.path)
          setHistory([result.path])
          setHistoryIndex(0)
        }
      })
      .catch((reason: unknown) => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setDirectoryError(
            reason instanceof Error ? reason.message : '目录无法读取。'
          )
        }
      })
    return () => controller.abort()
  }, [
    directoryReload,
    hidden,
    includeFiles,
    open,
    path,
    selectionMode,
    setData,
    setDirectoryError,
    setHistory,
    setHistoryIndex,
    setPath
  ])
  if (!open) return null
  const destination =
    destinationProject && data?.path === path && !directoryError
      ? selected[0] || path
      : ''
  const preview =
    destination && destinationProject
      ? formatProjectPath(destination, destinationProject.name)
      : ''
  const suffixes = extensions
    .split(/[,，\s]+/)
    .map(item => item.replace(/^\./, '').toLowerCase())
    .filter(Boolean)
  const items = [
    ...(data?.directories ?? []).map(item => ({
      ...item,
      kind: 'directory' as const
    })),
    ...(includeFiles || selectionMode !== 'directory'
      ? (data?.files ?? []).map(item => ({ ...item, kind: 'file' as const }))
      : [])
  ].filter(item => {
    if (!item.name.toLowerCase().includes(query.toLowerCase())) return false
    return (
      item.kind !== 'file' ||
      selectionMode !== 'extension' ||
      suffixes.length === 0 ||
      suffixes.some(suffix => item.name.toLowerCase().endsWith(`.${suffix}`))
    )
  })
  const selectDirectory = (
    itemPath: string,
    event: Pick<MouseEvent<HTMLButtonElement>, 'metaKey' | 'ctrlKey'>
  ) =>
    setSelected(current =>
      multiple && (event.metaKey || event.ctrlKey)
        ? current.includes(itemPath)
          ? current.filter(entry => entry !== itemPath)
          : [...current, itemPath]
        : [itemPath]
    )
  // The home directory is identified by its location kind, not by array
  // position: the workspace root is prepended to roots and would otherwise
  // shadow the real user home.
  const home =
    data?.locations?.find(location => location.kind === 'home')?.path ??
    data?.roots[0] ??
    ''
  const workspacePath =
    data?.locations?.find(location => location.kind === 'workspace')?.path ?? ''
  const favorites: Array<{
    name: string
    path: string
    kind: 'home' | 'workspace' | 'folder'
  }> = [
    ...(workspacePath
      ? [{ name: '工作区', path: workspacePath, kind: 'workspace' as const }]
      : []),
    { name: '主目录', path: home, kind: 'home' },
    ...[
      ['桌面', 'Desktop'],
      ['文稿', 'Documents'],
      ['下载', 'Downloads'],
      ['图片', 'Pictures']
    ].map(([name, folder]) => ({
      name,
      path: `${home}/${folder}`,
      kind: 'folder' as const
    }))
  ]
  // The disk list only shows real disks/volumes; home and the workspace live
  // in the favorites section above.
  const locations = (data?.locations ?? []).filter(
    location => location.kind === 'disk' || location.kind === 'volume'
  )
  // Finder sidebars represent directories too. In a directory picker, picking
  // one should both navigate there and make it immediately confirmable.
  const selectSidebarLocation = (nextPath: string) => {
    visit(nextPath)
    if (selectionMode !== 'file') setSelected([nextPath])
  }
  const goHistory = (step: number) => {
    const target = history[historyIndex + step]
    if (target) {
      setHistoryIndex(historyIndex + step)
      setPath(target)
      setSelected([])
    }
  }
  const directoryAction = async (
    method: 'POST' | 'DELETE',
    body: Record<string, string>
  ) => {
    try {
      const response = await fetch('/api/v1/directories', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(data.error || '目录操作未完成。')
      setDirectoryReload(current => current + 1)
      setDirectoryError('')
    } catch (reason) {
      setDirectoryError(
        reason instanceof Error ? reason.message : '目录操作未完成。'
      )
    }
  }
  return (
    <Modal
      open
      zIndex={priority ? GLOBAL_MODAL_Z_INDEX + 1 : undefined}
      onBackdropClick={() => setContextMenu(null)}
      ariaLabel={title}
    >
      <section
        className="directory-picker finder-picker theme-finder grid h-[min(700px,calc(100dvh-32px))] w-full max-w-5xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_70px_rgb(28_26_23/0.26)]"
        role="dialog"
        aria-label={title}
        onPointerDown={contextMenu ? () => setContextMenu(null) : undefined}
      >
        <header className="finder-header grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-b border-slate-200 px-4 py-3">
          <div className="finder-header-navigation flex flex-row items-center gap-2">
            <nav
              className="finder-navigation flex items-center gap-1"
              aria-label="目录导航"
            >
              <Button variant="icon" size="inherit"
                className="size-8 p-0"
                disabled={historyIndex <= 0 && !data?.parent}
                onClick={() =>
                  historyIndex > 0 ? goHistory(-1) : visit(data?.parent ?? '')
                }
                title="后退"
                aria-label="后退"
              >
                <ArrowLeft className="size-4" />
              </Button>
              <Button variant="icon" size="inherit"
                className="size-8 p-0"
                disabled={historyIndex >= history.length - 1}
                onClick={() => goHistory(1)}
                title="前进"
                aria-label="前进"
              >
                <ArrowRight className="size-4" />
              </Button>
              <Button variant="icon" size="inherit"
                className="size-8 p-0"
                onClick={() => setHidden(value => !value)}
                title={hidden ? '隐藏隐藏目录' : '显示隐藏目录'}
                aria-label={hidden ? '隐藏隐藏目录' : '显示隐藏目录'}
              >
                {hidden ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </Button>
            </nav>
          </div>
          <strong className="finder-location truncate text-center text-sm font-semibold text-slate-800">
            {data?.path
              ? /^[a-z]:[\\/]?$/i.test(data.path)
                ? `本地磁盘（${data.path.slice(0, 2).toUpperCase()}）`
                : data.path.split(/[\\/]/).filter(Boolean).pop() || '系统磁盘'
              : title}
          </strong>
          <div className="finder-context-tools flex items-center justify-end gap-2">
            {onModeChange && (
              <div
                className="flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
                role="tablist"
                aria-label="选择方式"
              >
                {(
                  [
                    ['directory', '目录'],
                    ['file', '文件'],
                    ['extension', '指定格式']
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    className={cn(
                      'rounded px-2 py-1 text-[11px] font-medium',
                      selectionMode === mode
                        ? 'bg-white text-slate-800 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    )}
                    key={mode}
                    onClick={() => onModeChange(mode)}
                    role="tab"
                    aria-selected={selectionMode === mode}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {selectionMode === 'extension' && onExtensionsChange && (
              <TextInput
                className="h-9 w-20 rounded-md border border-slate-300 px-2 text-xs text-slate-700 outline-none focus:border-brand-600"
                value={extensions}
                onChange={event => onExtensionsChange(event.target.value)}
                placeholder="ts, tsx"
                aria-label="文件格式"
              />
            )}
            <label className="flex h-9 w-44 items-center gap-2 rounded-md border border-slate-300 px-2.5 text-slate-400 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-100">
              <Search className="size-4" />
              <TextInput
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="搜索当前目录"
              />
            </label>
          </div>
        </header>
        <section className="grid min-h-0 grid-cols-[190px_minmax(0,1fr)]">
          <aside className="grid content-start gap-1 overflow-auto border-r border-slate-200 bg-slate-50 p-3">
            <small className="mb-1 px-2 text-[11px] font-semibold text-slate-400">
              常用
            </small>
            {favorites.map(item => (
              <button
                className={cn(
                  'flex min-h-8 items-center gap-2 rounded-md px-2 text-xs font-medium transition',
                  item.path === data?.path
                    ? 'bg-slate-200 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100'
                )}
                key={item.path}
                onClick={() => selectSidebarLocation(item.path)}
              >
                {item.kind === 'workspace' ? (
                  <FolderOpen className="size-4 text-slate-500" />
                ) : (
                  <Folder className="size-4 text-slate-500" />
                )}
                {item.name}
              </button>
            ))}
            {locations.length > 0 && (
              <>
                <small className="mb-1 mt-3 px-2 text-[11px] font-semibold text-slate-400">
                  磁盘
                </small>
                {locations.map(location => (
                  <button
                    className={cn(
                      'flex min-h-8 items-center gap-2 rounded-md px-2 text-xs font-medium transition',
                      location.path === data?.path
                        ? 'bg-slate-200 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-100'
                    )}
                    key={location.path}
                    onClick={() => selectSidebarLocation(location.path)}
                    title={location.path}
                  >
                    {location.kind === 'workspace' ? (
                      <FolderOpen className="size-4 text-slate-500" />
                    ) : location.kind === 'home' ? (
                      <Folder className="size-4 text-slate-500" />
                    ) : (
                      <HardDrive className="size-4 text-slate-500" />
                    )}
                    {location.name}
                  </button>
                ))}
              </>
            )}
          </aside>
          <main className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)]">
            <header className="grid grid-cols-[minmax(0,1fr)_auto] border-b border-slate-200 px-4 py-2 text-[11px] font-semibold text-slate-400">
              <span>名称</span>
              <span>操作</span>
            </header>
            <div className="grid content-start gap-0.5 overflow-auto p-2">
              {directoryError && (
                <div className="m-2 grid gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <strong>需要访问授权</strong>
                  <span>{directoryError}</span>
                  <RefreshButton
                    label="重试"
                    onClick={() => setDirectoryReload(current => current + 1)}
                    className="justify-self-start"
                  />
                </div>
              )}
              {items.map(item => (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2" key={item.path}>
                  <button
                    className={cn(
                      'grid min-h-9 min-w-0 items-center rounded-md px-2 text-left text-xs transition',
                      selected.includes(item.path)
                        ? 'bg-slate-200 text-slate-900'
                        : 'text-slate-700 hover:bg-slate-100',
                      selectionMode === 'directory' &&
                        item.kind === 'file' &&
                        'cursor-default opacity-55 hover:bg-transparent'
                    )}
                    type="button"
                    aria-pressed={item.kind === 'directory' && selectionMode === 'file' ? undefined : selected.includes(item.path)}
                    onClick={event => {
                      // Touch devices do not reliably dispatch dblclick. A
                      // short second tap is the mobile equivalent, and must not
                      // re-select the directory after navigation has started.
                      if (openedDirectoryByTapRef.current) {
                        openedDirectoryByTapRef.current = false
                        return
                      }
                      if (selectionMode === 'directory' && item.kind === 'file')
                        return
                      if (selectionMode === 'file' && item.kind === 'directory') {
                        visit(item.path)
                        return
                      }
                      if (destinationProject && selected[0] === item.path) {
                        setSelected([])
                        return
                      }
                      // 指定格式以当前目录为范围；点击匹配文件只是快捷地选中它所在目录。
                      selectDirectory(
                        selectionMode === 'extension' && item.kind === 'file'
                          ? (data?.path ?? item.path)
                          : item.path,
                        event
                      )
                    }}
                    onDoubleClick={() =>
                      item.kind === 'directory' && visit(item.path)
                    }
                    onPointerUp={event => {
                      if (
                        event.pointerType !== 'touch' ||
                        item.kind !== 'directory'
                      )
                        return
                      const timestamp = performance.now()
                      const previous = lastDirectoryTapRef.current
                      lastDirectoryTapRef.current = {
                        path: item.path,
                        timestamp
                      }
                      if (
                        previous?.path === item.path &&
                        timestamp - previous.timestamp <= 450
                      ) {
                        openedDirectoryByTapRef.current = true
                        lastDirectoryTapRef.current = null
                        visit(item.path)
                      }
                    }}
                    onContextMenu={event => {
                      if (item.kind !== 'directory') return
                      event.preventDefault()
                      event.stopPropagation()
                      setSelected([item.path])
                      setContextMenu({
                        x: event.clientX,
                        y: event.clientY,
                        target: item
                      })
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {item.kind === 'directory' ? (
                        <Folder className="size-4 shrink-0 text-slate-500" />
                      ) : (
                        <FileText className="size-4 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{item.name}</span>
                    </span>
                  </button>
                  {item.kind === 'directory' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="inherit"
                      className="min-h-9 gap-1 px-2 text-xs"
                      aria-label={`进入文件夹 ${item.name}`}
                      onClick={() => visit(item.path)}
                    >
                      进入
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  ) : (
                    <span className="text-center text-xs text-(--theme-text-muted)">文件</span>
                  )}
                </div>
              ))}
            </div>
          </main>
        </section>
        <footer
          className={cn(
            'flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3',
            destinationProject && 'flex-wrap'
          )}
        >
          {destinationProject ? (
            <div className="min-w-0 flex-auto basis-48 text-xs text-slate-500">
              <div
                className="truncate font-medium text-(--theme-text-primary)"
                title={preview}
              >
                {preview
                  ? `项目位置：${preview}`
                  : directoryError || '正在读取目录…'}
              </div>
            </div>
          ) : (
            <span
              className="min-w-0 truncate text-xs text-slate-500"
              title={data?.path ?? ''}
            >
              {data?.path ?? '正在读取目录…'}
            </span>
          )}
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" size="inherit" onClick={onClose}>
              取消
            </Button>
            <Button variant="primary" size="inherit"

              disabled={destinationProject ? !destination : !selected.length}
              onClick={() =>
                onSelect(destinationProject ? [destination] : selected)
              }
            >
              {destinationProject
                ? selected.length && selected[0] !== path
                  ? '使用所选目录'
                  : '使用当前目录'
                : multiple
                  ? `添加所选目录（${selected.length}）`
                  : selectionMode === 'file'
                    ? '选择文件'
                    : '选择'}
            </Button>
          </div>
        </footer>
      </section>
      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="workbench-tools-menu workbench-side-submenu fixed [--workbench-menu-layer:210]"
          style={contextMenuStyle}
          role="menu"
          onKeyDown={navigateMenu}
          aria-label="目录操作"
          onClick={event => event.stopPropagation()}
        >
          <button
            className="workbench-action-item"
            onClick={() => {
              setNewFolderName(' ')
              setContextMenu(null)
            }}
          >
            <FolderPlus className="size-4 shrink-0" aria-hidden="true" />
            新建文件夹
          </button>
          {contextMenu.target && (
            <button
              className="workbench-action-item"
              data-destructive
              onClick={() => {
                setDeleteTarget(contextMenu.target ?? null)
                setContextMenu(null)
              }}
            >
              <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              删除文件夹
            </button>
          )}
        </div>
      )}
      {newFolderName !== '' && (
        <Modal open ariaLabel="新建文件夹">
          <form
            className="modal-surface grid w-full max-w-sm gap-3"
            onSubmit={event => {
              event.preventDefault()
              const name = newFolderName.trim()
              if (!name || !data?.path) return
              void directoryAction('POST', { path: data.path, name })
              setNewFolderName(' ')
            }}
          >
            <header>
              <strong className="text-sm">新建文件夹</strong>
            </header>
            <TextInput
              autoFocus
              className="h-9 rounded-md border border-slate-300 px-2 text-sm outline-none focus:border-brand-600"
              value={newFolderName}
              onChange={event => setNewFolderName(event.target.value)}
              placeholder="文件夹名称"
            />
            <footer className="flex justify-end gap-2">
              <Button variant="secondary" size="inherit"
                type="button"

                onClick={() => setNewFolderName('')}
              >
                取消
              </Button>
              <button
                className="primary-button"
                disabled={!newFolderName.trim()}
              >
                创建文件夹
              </button>
            </footer>
          </form>
        </Modal>
      )}
      {deleteTarget && (
        <ConfirmDialog
          open
          title="删除文件夹"
          subtitle={deleteTarget.name}
          message="将永久删除该文件夹及其中的全部内容，此操作无法撤销。"
          confirmLabel="删除"
          destructive
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            void directoryAction('DELETE', { path: deleteTarget.path })
            setDeleteTarget(null)
          }}
        />
      )}
    </Modal>
  )
}
