import { useState } from 'react'
import { authRequest } from '../lib/workbenchAuth'
import { Button } from './Button'
import { SettingsMessage } from './SettingsCard'
import { TextInput } from './ui/fields'

export function PasswordControl({
  target,
  onChanged
}: {
  target?: string
  onChanged?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const title = target ? '重置密码' : '修改密码'
  if (!open)
    return (
      <div className="flex flex-wrap items-center gap-2">
        {done && (
          <span role="status" className="text-xs">
            密码已重置
          </span>
        )}
        <Button
          type="button"
          variant="secondary"
          aria-label={target ? '重置 ' + target + ' 的密码' : title}
          onClick={() => {
            setError('')
            setDone(false)
            setOpen(true)
          }}
        >
          {title}
        </Button>
      </div>
    )
  return (
    <form
      className="grid w-full min-w-0 gap-2"
      onSubmit={async event => {
        event.preventDefault()
        if (busy) return
        const data = new FormData(event.currentTarget)
        const password = data.get('password'),
          confirmation = data.get('confirmation')
        if (password !== confirmation)
          return setError('两次输入的新密码不一致。')
        if (!target && password === data.get('currentPassword'))
          return setError('新密码不能与当前密码相同。')
        setBusy(true)
        setError('')
        try {
          await authRequest(
            target ? 'accounts/' + encodeURIComponent(target) : 'password',
            {
              method: target ? 'PATCH' : 'POST',
              body: JSON.stringify({
                password,
                confirmation,
                currentPassword: data.get('currentPassword') ?? undefined
              })
            }
          )
          setOpen(false)
          if (target) setDone(true)
          else {
            window.alert('密码已修改，请使用新密码重新登录。')
            onChanged?.()
          }
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : '密码更新失败。')
        } finally {
          setBusy(false)
        }
      }}
    >
      <p className="m-0 text-xs leading-5 text-(--theme-text-secondary)">
        {target ? '重置 ' + target + ' 的密码后，该账户' : '修改密码后，你'}
        的所有设备都需要重新登录。GitHub 绑定会保留。
      </p>
      {!target && (
        <TextInput
          required
          disabled={busy}
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          aria-label="当前密码"
          placeholder="当前密码"
        />
      )}
      <TextInput
        required
        disabled={busy}
        name="password"
        type="password"
        autoComplete="new-password"
        aria-label="新密码"
        placeholder="新密码"
      />
      <TextInput
        required
        disabled={busy}
        name="confirmation"
        type="password"
        autoComplete="new-password"
        aria-label="确认新密码"
        placeholder="确认新密码"
      />
      {error && <SettingsMessage tone="error">{error}</SettingsMessage>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => setOpen(false)}
        >
          取消
        </Button>
        <Button type="submit" loading={busy}>
          {target ? '确认重置' : '确认修改'}
        </Button>
      </div>
    </form>
  )
}
