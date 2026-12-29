import { TextArea } from '../ui/fields'
import { useState, useId, useRef } from 'react'
import { DataDialog } from './DataDialog'
import { Button } from '../Button'
import { dataInputClass } from './DataResults'
import type { SQLiteRowEditorProps } from './SQLiteRowEditor.d'

export function SQLiteRowEditor({
  names,
  row,
  metadata,
  onClose,
  onGenerate
}: SQLiteRowEditorProps) {
  const writable = metadata.filter(c => c.hidden === 0 && c.pk === 0)
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      writable.map(c => [
        c.name,
        JSON.stringify(row[names.indexOf(c.name)]) ?? 'null'
      ])
    )
  )
  const [invalid, setInvalid] = useState<string | null>(null)
  const errorID = useId()
  const controls = useRef(new Map<string, HTMLTextAreaElement>())
  const original = (name: string) =>
    JSON.stringify(row[names.indexOf(name)]) ?? 'null'
  const primary = metadata.filter(column => column.pk > 0)
  const changed = writable.filter(column => {
    try {
      return (
        JSON.stringify(JSON.parse(draft[column.name])) !== original(column.name)
      )
    } catch {
      return true
    }
  })
  const generate = () => {
    const changes = new Map<string, unknown>()
    for (const { name } of writable) {
      try {
        changes.set(name, JSON.parse(draft[name]))
      } catch {
        setInvalid(name)
        controls.current.get(name)?.focus()
        return
      }
    }
    onGenerate(Object.fromEntries(changes))
  }
  return (
    <DataDialog open title="编辑 SQLite 行" onClose={onClose}>
      <p className="text-xs">
        填写 JSON 值：文本使用双引号，数字直接填写，空值为
        null。仅生成变更字段的 SQL，主键和生成列不更新。
      </p>
      {primary.length > 0 && (
        <p className="text-xs wrap-anywhere">
          主键 {primary.map(c => c.name + ' = ' + original(c.name)).join('，')}
        </p>
      )}
      {writable.map(c => (
        <label key={c.name} className="text-xs">
          {c.name}
          <TextArea
            ref={node => {
              if (node) controls.current.set(c.name, node)
              else controls.current.delete(c.name)
            }}
            aria-invalid={invalid === c.name}
            aria-describedby={invalid === c.name ? errorID : undefined}
            className={`${dataInputClass} mt-1 font-mono`}
            value={draft[c.name]}
            onChange={e => {
              if (invalid === c.name) setInvalid(null)
              setDraft({ ...draft, [c.name]: e.target.value })
            }}
          />
        </label>
      ))}
      {!writable.length && <p>此表没有可自动编辑的字段。</p>}
      {!!changed.length && (
        <details className="text-xs">
          <summary className="cursor-pointer">
            查看 {changed.length} 个字段的变化
          </summary>
          {changed.map(c => (
            <p
              key={c.name}
              className="max-h-24 overflow-auto whitespace-pre-wrap wrap-anywhere"
            >
              {c.name} · {original(c.name)} → {draft[c.name]}
            </p>
          ))}
        </details>
      )}
      {invalid !== null && (
        <p
          id={errorID}
          role="alert"
          className="text-sm text-red-600 dark:text-red-400"
        >
          {invalid} 需要有效的 JSON 值。空字符串填写 ""，空值填写 null。
        </p>
      )}
      <footer className="flex justify-end gap-2">
        <Button onClick={onClose}>取消</Button>
        <Button disabled={!writable.length} onClick={generate}>
          生成变更 SQL
        </Button>
      </footer>
    </DataDialog>
  )
}
