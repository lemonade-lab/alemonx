import { NativeSelect, TextArea } from './ui/fields'
import { Loader2, Send } from './icons'
import { isActionAvailable, qqActionCatalog } from './qqActionCatalog'
import { scopeName, type QQ9ShellProps } from './chatMessageUtils'

export function QQ9Tools({
  groups,
  showUnavailable,
  setShowUnavailable,
  activeDefinition,
  activeAction,
  chooseAction,
  currentScopeForActions,
  formValues,
  setFormValues,
  busy,
  executeTool
}: Pick<
  QQ9ShellProps,
  | 'groups'
  | 'showUnavailable'
  | 'setShowUnavailable'
  | 'activeDefinition'
  | 'activeAction'
  | 'chooseAction'
  | 'currentScopeForActions'
  | 'formValues'
  | 'setFormValues'
  | 'busy'
  | 'executeTool'
>) {
  const updateField = (key: string, value: unknown) =>
    setFormValues(current => ({ ...current, [key]: value }))
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-2 overflow-hidden px-1 py-3">
      <header className="px-1">
        <strong className="block text-[13px]">机器人能力</strong>
        <small className="mt-0.5 block text-[10px] text-(--theme-text-muted)">
          当前上下文：{scopeName(currentScopeForActions)}
        </small>
        <label className="mt-2 flex items-center gap-1.5 text-[11px] text-(--theme-text-muted)">
          <input
            type="checkbox"
            checked={showUnavailable}
            onChange={event => setShowUnavailable(event.target.checked)}
          />
          显示当前会话不可用的动作
        </label>
      </header>
      <div className="min-h-0 overflow-auto">
        {groups.map(group => {
          const actions = qqActionCatalog.filter(action => {
            if (action.group !== group) return false
            return (
              showUnavailable ||
              isActionAvailable(action, currentScopeForActions)
            )
          })
          if (!actions.length) return null
          return (
            <section className="mb-3" key={group}>
              <b className="mb-1 block px-1 text-[11px] text-(--theme-text-muted)">
                {group}
              </b>
              <div className="grid gap-1">
                {actions.map(action => {
                  const available = isActionAvailable(
                    action,
                    currentScopeForActions
                  )
                  return (
                    <button
                      key={action.id}
                      className={`rounded-md border px-2 py-1.5 text-left text-[11px] transition ${activeAction === action.id ? 'border-(--theme-accent-soft-border) bg-(--theme-accent-soft) text-(--theme-accent-text)' : 'border-(--theme-border-subtle) bg-(--theme-surface-raised) text-(--theme-text-secondary) hover:border-(--theme-accent-soft-border)'} ${available ? '' : 'opacity-55'}`}
                      onClick={() => chooseAction(action)}
                      title={action.description || action.id}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate">{action.title}</span>
                        <code className="shrink-0 text-[9px] text-(--theme-text-muted)">
                          {action.id}
                        </code>
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      <section className="max-h-[46%] min-h-0 overflow-auto rounded-lg border border-(--theme-border-default) bg-(--theme-surface-raised) p-2">
        {activeDefinition ? (
          <>
            <header className="mb-2">
              <strong className="block truncate text-xs">
                {activeDefinition.title}
              </strong>
              <small className="mt-0.5 block wrap-anywhere text-[10px] text-(--theme-text-muted)">
                {activeDefinition.description || activeDefinition.id}
              </small>
            </header>
            <div className="grid gap-2">
              {activeDefinition.fields.map(field => (
                <label
                  key={field.key}
                  className="grid gap-1 text-[11px] text-(--theme-text-secondary)"
                >
                  <span>
                    {field.label}
                    {field.required ? (
                      <span className="text-(--theme-danger-text)"> *</span>
                    ) : null}
                  </span>
                  {field.kind === 'textarea' ? (
                    <TextArea
                      className="qq9-text-input min-h-16 rounded-md border border-(--theme-border-default) bg-(--theme-surface-input) px-2 py-1.5 text-[11px] text-(--theme-text-primary)"
                      value={String(formValues[field.key] ?? '')}
                      placeholder={field.placeholder}
                      onChange={event =>
                        updateField(field.key, event.target.value)
                      }
                    />
                  ) : field.kind === 'select' ? (
                    <NativeSelect
                      className="rounded-md border border-(--theme-border-default) bg-(--theme-surface-input) px-2 py-1.5 text-[11px]"
                      value={String(formValues[field.key] ?? '')}
                      onChange={event =>
                        updateField(field.key, event.target.value)
                      }
                    >
                      <option value="">默认</option>
                      {(field.options || []).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : field.kind === 'boolean' ? (
                    <span className="flex items-center gap-1.5 text-(--theme-text-muted)">
                      <input
                        type="checkbox"
                        checked={Boolean(formValues[field.key])}
                        onChange={event =>
                          updateField(field.key, event.target.checked)
                        }
                      />
                      {field.help || '启用'}
                    </span>
                  ) : field.kind === 'file' ? (
                    <input
                      className="text-[11px]"
                      type="file"
                      onChange={event =>
                        updateField(field.key, event.target.files?.[0])
                      }
                    />
                  ) : (
                    <input
                      className="qq9-text-input rounded-md border border-(--theme-border-default) bg-(--theme-surface-input) px-2 py-1.5 text-[11px] text-(--theme-text-primary)"
                      type={field.kind === 'number' ? 'number' : 'text'}
                      value={String(formValues[field.key] ?? '')}
                      placeholder={field.placeholder}
                      onChange={event =>
                        updateField(field.key, event.target.value)
                      }
                    />
                  )}
                </label>
              ))}
              {!activeDefinition.fields.length ? (
                <p className="rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2 py-2 text-[11px] text-(--theme-text-muted)">
                  此动作不需要额外参数。
                </p>
              ) : null}
              <button
                className="mt-1 inline-flex items-center justify-center gap-1 rounded-md border-0 bg-(--theme-accent) px-2.5 py-2 text-xs text-(--theme-accent-contrast) disabled:cursor-not-allowed disabled:opacity-45"
                disabled={busy}
                onClick={() => void executeTool()}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                执行动作
              </button>
            </div>
          </>
        ) : (
          <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
            选择一个动作后在这里填写参数。
          </p>
        )}
      </section>
    </div>
  )
}
