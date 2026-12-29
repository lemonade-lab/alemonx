import { NativeSelect } from './ui/fields'
import { type QQChatPreferences } from './qqChatStorage'

export function QQ9Settings({
  preferences,
  setPreferences,
  clearHistory,
  resetLayout,
  recordMessages,
  recordBytes,
  onClearServerHistory,
  serverClearing
}: {
  preferences: QQChatPreferences
  setPreferences: React.Dispatch<React.SetStateAction<QQChatPreferences>>
  clearHistory: () => void
  resetLayout: () => void
  recordMessages: number
  recordBytes: number
  onClearServerHistory: () => void
  serverClearing: boolean
}) {
  return (
    <div className="grid h-full min-h-0 content-start gap-3 overflow-auto px-1 py-3">
      <header className="px-1">
        <strong className="block text-[13px]">聊天设置</strong>
        <small className="mt-0.5 block text-[10px] text-(--theme-text-muted)">
          记录保存在本机缓存与服务端数据库，可随时清理
        </small>
      </header>
      <SettingSelect
        label="聊天密度"
        value={preferences.density}
        options={[
          ['comfortable', '舒适'],
          ['compact', '紧凑']
        ]}
        onChange={density =>
          setPreferences(current => ({
            ...current,
            density: density as QQChatPreferences['density']
          }))
        }
      />
      <SettingSelect
        label="文字大小"
        value={preferences.fontSize}
        options={[
          ['small', '小'],
          ['medium', '中'],
          ['large', '大']
        ]}
        onChange={fontSize =>
          setPreferences(current => ({
            ...current,
            fontSize: fontSize as QQChatPreferences['fontSize']
          }))
        }
      />
      <SettingSelect
        label="历史保留"
        value={String(preferences.historyDays)}
        options={[
          ['7', '7 天'],
          ['30', '30 天']
        ]}
        onChange={value =>
          setPreferences(current => ({
            ...current,
            historyDays: Number(value) as 7 | 30
          }))
        }
      />
      <SettingSelect
        label="收藏保留"
        value={preferences.favoriteRetention}
        options={[
          ['7d', '7 天'],
          ['30d', '30 天'],
          ['forever', '长期']
        ]}
        onChange={favoriteRetention =>
          setPreferences(current => ({
            ...current,
            favoriteRetention:
              favoriteRetention as QQChatPreferences['favoriteRetention']
          }))
        }
      />
      <label className="flex items-center gap-1.5 text-[11px] text-(--theme-text-muted)">
        <input
          type="checkbox"
          checked={preferences.autoProfile}
          onChange={event =>
            setPreferences(current => ({
              ...current,
              autoProfile: event.target.checked
            }))
          }
        />
        自动读取会话资料
      </label>
      <div className="mt-1 grid gap-1.5">
        <section className="grid gap-1 rounded-md border border-(--theme-border-default) bg-(--theme-surface-raised) p-2">
          <strong className="text-[11px] text-(--theme-text-secondary)">
            服务端记录
          </strong>
          <small className="text-[10px] leading-4 text-(--theme-text-muted)">
            已保存 {recordMessages} 条消息
            {recordBytes > 0
              ? `（约 ${(recordBytes / 1024).toFixed(1)} KB）`
              : ''}
          </small>
          <button
            className="rounded-md border border-(--theme-border-default) bg-(--theme-surface-raised) p-2 text-left text-[11px] text-(--theme-danger-text) hover:border-(--theme-accent-soft-border)"
            disabled={serverClearing}
            onClick={onClearServerHistory}
          >
            {serverClearing ? '正在清理…' : '清空服务端记录'}
          </button>
        </section>
        <button
          className="rounded-md border border-(--theme-border-default) bg-(--theme-surface-raised) p-2 text-left text-[11px] text-(--theme-text-secondary) hover:border-(--theme-accent-soft-border) hover:text-(--theme-accent-text)"
          onClick={resetLayout}
        >
          重置聊天布局与偏好
        </button>
        <button
          className="rounded-md border border-(--theme-border-default) bg-(--theme-surface-raised) p-2 text-left text-[11px] text-(--theme-danger-text) hover:border-(--theme-accent-soft-border)"
          onClick={clearHistory}
        >
          清除本机聊天历史
        </button>
      </div>
    </div>
  )
}

function SettingSelect({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: string
  options: Array<[string, string]>
  onChange: (value: string) => void
}) {
  return (
    <label className="flex items-center justify-between text-xs">
      <span>{label}</span>
      <NativeSelect
        className="rounded border border-(--theme-border-default) bg-(--theme-surface-raised) p-1 text-[11px]"
        value={value}
        onChange={event => onChange(event.target.value)}
      >
        {options.map(([id, title]) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </NativeSelect>
    </label>
  )
}
