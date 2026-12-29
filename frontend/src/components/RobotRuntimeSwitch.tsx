import { Button } from './Button'
import { useState } from 'react'
import { RefreshButton } from './RefreshButton'
import {
  useApplyRobotRuntimeSwitchMutation,
  useLazyRobotRuntimeSwitchQuery,
  type RuntimeSwitchPlan,
  type ProjectRuntime
} from '../store/workspaceApi'
import { EnvironmentFixDialog } from './EnvironmentFixDialog'
import { Modal } from './Modal'

const labels = { node: 'Node.js', bun: 'Bun' }

function requestError(reason: unknown) {
  const error = reason as { data?: { error?: string }; message?: string }
  return error?.data?.error || error?.message || '操作失败，请重新检查后重试。'
}

export function RobotRuntimeSwitch({
  root,
  current,
  onChanged,
  disabled
}: {
  root: string
  current: ProjectRuntime
  onChanged: () => void
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const [repair, setRepair] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState('')
  const [checked, setChecked] = useState<{
    root: string
    plan: RuntimeSwitchPlan
  } | null>(null)
  const plan = checked?.root === root ? checked.plan : undefined
  const [load, { isFetching }] = useLazyRobotRuntimeSwitchQuery()
  const [apply, { isLoading: applying }] = useApplyRobotRuntimeSwitchMutation()
  const target = current === 'bun' ? 'node' : 'bun'
  const preview =
    plan?.target === target && plan.current === current && plan.revision
      ? plan
      : undefined
  const missing =
    preview?.check.status === 'missing' || preview?.check.status === 'warning'

  async function check() {
    setFailure('')
    try {
      setChecked(null)
      const result = await load({ root, target }, false).unwrap()
      if (
        result.current !== current ||
        result.target !== target ||
        !result.revision
      ) {
        setFailure('项目状态已变化，请重新检查运行时。')
        return
      }
      setChecked({ root, plan: result })
    } catch (reason) {
      setFailure(requestError(reason))
    }
  }

  async function confirm() {
    if (!preview || preview.blocked.length || applying || isFetching || failure)
      return
    setFailure('')
    try {
      await apply({ root, target, revision: preview.revision }).unwrap()
      setOpen(false)
      setMessage(`${labels[target]}`)
      onChanged()
    } catch (reason) {
      setFailure(requestError(reason))
    }
  }

  return (
    <>
      <Button variant="secondary" size="inherit"
        className="whitespace-nowrap"
        disabled={disabled || applying}
        onClick={() => {
          setMessage('')
          setOpen(true)
          void check()
        }}
      >
        切换运行时
      </Button>
      {message && (
        <span role="status" className="text-xs">
          {message}
        </span>
      )}
      <Modal
        open={open && !repair}
        ariaLabel="切换项目运行时"
        onClose={() => !applying && setOpen(false)}
      >
        <section className="modal-surface grid max-h-[calc(100dvh-48px)] w-full max-w-md gap-4 overflow-auto">
          <header>
            <h2 className="m-0 text-base font-semibold">切换项目运行时</h2>
            <p className="mt-1 text-sm">
              {labels[current]} → {labels[target]}
            </p>
          </header>
          {isFetching ? (
            <p role="status">正在检查环境和项目…</p>
          ) : (
            preview && (
              <div className="grid gap-2 text-sm">
                <p>
                  目标包管理器 {preview.packageManager}
                  {preview.version && ` · ${preview.version}`}
                </p>
                {preview.check.status === 'outdated' && (
                  <p className="text-sm text-(--theme-text-secondary)">
                    {preview.check.suggestion}
                  </p>
                )}
                <ul className="list-disc pl-5">
                  {preview.changes.map(change => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
                {preview.blocked.length > 0 && (
                  <ul
                    role="alert"
                    className="list-disc pl-5 text-(--theme-text-danger)"
                  >
                    {preview.blocked.map(item => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            )
          )}
          {failure && (
            <p role="alert" className="text-sm text-(--theme-text-danger)">
              {failure}
            </p>
          )}
          <footer className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="inherit"

              disabled={applying}
              onClick={() => setOpen(false)}
            >
              取消
            </Button>
            <RefreshButton
              label="重新检查"
              disabled={isFetching || applying}
              onClick={() => void check()}
              busy={isFetching}
            />
            {missing && preview && (
              <Button variant="secondary" size="inherit"

                disabled={isFetching || applying}
                onClick={() => setRepair(true)}
              >
                安装 {labels[target]}
              </Button>
            )}
            <Button variant="primary" size="inherit"

              disabled={
                isFetching ||
                applying ||
                !preview ||
                Boolean(failure) ||
                preview.blocked.length > 0
              }
              onClick={() => void confirm()}
            >
              {applying ? '正在切换…' : '确认切换'}
            </Button>
          </footer>
        </section>
      </Modal>
      {repair && preview && (
        <EnvironmentFixDialog
          check={preview.check}
          platform={preview.platform}
          onClose={() => setRepair(false)}
          onInstalled={() => void check()}
        />
      )}
    </>
  )
}
