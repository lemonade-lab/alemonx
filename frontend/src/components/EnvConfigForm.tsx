import { TextInput } from './ui/fields'
import { useEffect, useId, useRef, useState } from 'react'
import { KeyRound, Plus, Trash2 } from './icons'
import { RobotPanel } from './RobotPanel'
import { OpenTextFileButton } from './OpenTextFileButton'

type Entry = { line?: number; key: string; value: string }
type Props = {
  content: string
  onChange: (content: string) => void
  onOpenText: () => void
}

function parse(content: string): Entry[] {
  return content
    .replace(/\r/g, '')
    .split('\n')
    .flatMap((line, index) => {
      const match = line.match(
        /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/
      )
      return match ? [{ line: index, key: match[1], value: match[2] }] : []
    })
}

export function EnvConfigForm({ content, onChange, onOpenText }: Props) {
  const [entries, setEntries] = useState<Entry[]>([])
  const prefix = useId()
  const [showSecrets, setShowSecrets] = useState(false)
  const lastEdit = useRef<string | null>(null)
  useEffect(() => {
    if (lastEdit.current !== content) {
      setEntries(parse(content))
      setShowSecrets(false)
    }
    lastEdit.current = null
  }, [content, setEntries])
  const counts = new Map<string, number>()
  for (const entry of entries) {
    const key = entry.key.trim()
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const duplicates = [...counts]
    .filter(([, count]) => count > 1)
    .map(([key]) => key)
  const sensitive = (key: string) =>
    /TOKEN|SECRET|PASS(WOR)?D|PRIVATE|CREDENTIAL|API_?KEY|AUTH|COOKIE/i.test(
      key
    )
  // Edit the corresponding source line only. Comments and unrecognised directives stay intact.
  const update = (
    index: number,
    field?: keyof Pick<Entry, 'key' | 'value'>,
    value = ''
  ) => {
    const next = entries.map(item => ({ ...item }))
    const entry = next[index]
    const lines = content ? content.split(/\r?\n/) : []
    const newline = content.includes('\r\n') ? '\r\n' : '\n'
    if (field) entry[field] = value
    if (!field || !entry.key.trim()) {
      const removed = entry.line
      if (removed !== undefined) {
        lines.splice(removed, 1)
        for (const item of next)
          if (item.line !== undefined && item.line > removed) item.line--
        entry.line = undefined
      }
      if (!field) next.splice(index, 1)
    } else {
      if (entry.line === undefined) {
        entry.line =
          lines.length && !lines.at(-1) ? lines.length - 1 : lines.length
        lines.splice(entry.line, 0, '')
        if (lines.length === 1) lines.push('')
      }
      const start = lines[entry.line].match(/^\s*(?:export\s+)?/)?.[0] ?? ''
      lines[entry.line] = start + entry.key.trim() + '=' + entry.value
    }
    setEntries(next)
    const text = lines.join(newline)
    lastEdit.current = text
    onChange(text)
  }
  const inputClass =
    'min-h-9 min-w-0 rounded-md border border-slate-300 bg-white px-2.5 font-mono text-sm text-slate-700 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100'
  return (
    <RobotPanel
      scrollBody
      className="env-config-form max-w-190"
      icon={<KeyRound className="size-4" />}
      title="环境变量"
      description="管理密钥、端口和第三方服务地址"
      actions={<OpenTextFileButton file=".env" onOpen={onOpenText} />}
    >
      <div className="grid gap-2">
        {entries.some(entry => sensitive(entry.key)) && (
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={showSecrets}
              onChange={event => setShowSecrets(event.target.checked)}
            />
            显示敏感值
          </label>
        )}
        {!!duplicates.length && (
          <p
            role="status"
            id={prefix}
            className="text-xs text-(--theme-danger-text)"
          >
            变量名重复，请核对生效顺序。{duplicates.join('、')}
          </p>
        )}
        {entries.map((entry, index) => (
          <div
            className="env-config-entry grid grid-cols-1 items-center gap-2"
            key={index}
          >
            <TextInput
              className={inputClass}
              aria-label={`变量名，第 ${index + 1} 项`}
              aria-describedby={
                duplicates.includes(entry.key.trim()) ? prefix : undefined
              }
              value={entry.key}
              onChange={event => update(index, 'key', event.target.value)}
              placeholder="变量名，例如 BOT_TOKEN"
            />
            <span className="env-config-equals hidden justify-self-center font-mono text-slate-400">
              =
            </span>
            <input
              className={inputClass}
              aria-label={`${entry.key || '变量'} 的值，第 ${index + 1} 项`}
              type={!showSecrets && sensitive(entry.key) ? 'password' : 'text'}
              autoComplete="off"
              value={entry.value}
              onChange={event => update(index, 'value', event.target.value)}
              placeholder="变量值"
            />
            <button
              className="env-config-remove inline-flex size-8 items-center justify-center justify-self-end rounded-md text-slate-400 hover:text-red-700"
              onClick={() => update(index)}
              aria-label="移除此变量"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <button
        className="env-config-add inline-flex min-h-8 items-center gap-1.5 justify-self-start rounded-md px-2.5 text-xs font-semibold text-slate-500 hover:text-brand-600"
        onClick={() =>
          setEntries(current => [...current, { key: '', value: '' }])
        }
      >
        <Plus className="size-4" />
        添加环境变量
      </button>
    </RobotPanel>
  )
}
