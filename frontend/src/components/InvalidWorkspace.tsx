import { Button } from './Button'
import { X } from './icons'
import { Modal } from './Modal'
import { type Project } from './dashboardProjectUtils'

export function InvalidWorkspace({
  project,
  reason,
  onRemove,
  onChoose
}: {
  project: Project
  reason?: string
  onRemove: () => void
  onChoose: () => void
}) {
  return (
    <section className="mx-auto my-7 grid w-full max-w-155 grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5 rounded-panel border border-(--theme-danger) bg-(--theme-warning-soft) p-4">
      <i className="inline-flex size-9.5 items-center justify-center rounded-[10px] bg-(--theme-danger-soft) text-lg font-extrabold not-italic text-(--theme-danger-text)">
        !
      </i>
      <div className="grid min-w-0 gap-1">
        <strong className="text-[0.92rem] text-(--theme-danger-text)">
          机器人目录不可用
        </strong>
        <span
          className="truncate text-[0.74rem] text-(--theme-text-muted)"
          title={project.path}
        >
          {project.path}
        </span>
        <small className="truncate text-[0.74rem] text-(--theme-text-muted)">
          {reason || '目录不存在或不再是可管理的机器人项目。'}
        </small>
      </div>
      <footer className="col-span-full flex justify-end gap-2 border-t border-(--theme-danger-soft) pt-3">
        <Button variant="secondary" size="inherit" onClick={onRemove}>
          移除旧目录
        </Button>
        <Button variant="primary" size="inherit" onClick={onChoose}>
          重新选择目录
        </Button>
      </footer>
    </section>
  )
}
export function InvalidDirectoryDialog({
  path,
  onClose,
  onCreate
}: {
  path: string
  onClose: () => void
  onCreate: () => void
}) {
  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel="目录不是合法机器人项目"
      className="bg-slate-950/25 p-6"
    >
      <section
        className="modal-surface invalid-directory-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="目录不是合法机器人项目"
      >
        <header>
          <i>!</i>
          <div>
            <strong>所选目录不是合法机器人目录</strong>
            <small title={path}>{path}</small>
          </div>
          <Button variant="icon" size="inherit"

            onClick={onClose}
            aria-label="关闭提示"
          >
            <X />
          </Button>
        </header>
        <p>
          这里缺少 <code>package.json</code>
          ，因此不能作为已有机器人管理。你可以选择一个已有机器人目录，或在这里创建新机器人。
        </p>
        <footer>
          <Button variant="secondary" size="inherit" onClick={onClose}>
            重新选择
          </Button>
          <Button variant="primary" size="inherit" onClick={onCreate}>
            前往引导创建
          </Button>
        </footer>
      </section>
    </Modal>
  )
}
