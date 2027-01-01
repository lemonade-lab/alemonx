import { Button } from './Button'
import { ArrowRight, FolderOpen, GitBranch, Plus } from './icons'

type Props = {
  onImport?: () => void
  onCreate: () => void
  onAdd: () => void
  onClone: () => void
}

export function WorkspaceWelcome({
  onCreate,
  onAdd,
  onClone,
  onImport
}: Props) {
  return (
    <section
      className="col-span-full flex min-h-full flex-col items-center justify-center gap-6 px-5 py-8"
      aria-labelledby="workspace-welcome-title"
    >
      <div className="max-w-xl text-center">
        <h1
          id="workspace-welcome-title"
          className="m-0 text-2xl font-semibold text-(--theme-text-strong)"
        >
          开始管理你的机器人
        </h1>
      </div>
      <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-2">
        {[
          {
            title: '创建机器人',
            icon: Plus,
            onClick: onCreate,
            featured: true
          },
          {
            title: '添加本地机器人',
            icon: FolderOpen,
            onClick: onAdd
          },
          {
            title: '克隆 Git 仓库',
            icon: GitBranch,
            onClick: onClone
          }
        ].map(({ title, icon: Icon, onClick, featured }) => (
          <button
            key={title}
            type="button"
            onClick={onClick}
            className={`group flex min-w-0 flex-col items-start gap-3 rounded-xl border border-(--theme-border-default) bg-(--theme-surface-panel) p-5 text-left transition hover:border-(--theme-accent) hover:bg-(--theme-surface-hover) focus-visible:ring-2 focus-visible:ring-(--theme-accent) ${featured ? 'sm:col-span-2' : ''}`}
          >
            <Icon
              className="size-6 text-(--theme-accent-text)"
              aria-hidden="true"
            />
            <span className="text-base font-semibold text-(--theme-text-strong)">
              {title}
            </span>
            <span className="mt-auto text-(--theme-accent-text)">
              <ArrowRight className="size-4" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      {onImport && (
        <Button
          variant="secondary"
          size="inherit"
          type="button"
          onClick={onImport}
        >
          导入浏览器中的机器人列表
        </Button>
      )}
    </section>
  )
}
