type DiffLine = {
  text: string
  kind: '' | 'hunk' | 'meta' | 'add' | 'del'
  oldLine?: number
  newLine?: number
}

function formatDiff(diff: string): DiffLine[] {
  let oldLine: number | undefined
  let newLine: number | undefined

  return diff.split('\n').map(text => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text)
    if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      return { text, kind: 'hunk' }
    }
    if (text.startsWith('diff --git')) {
      oldLine = undefined
      newLine = undefined
    }
    if (oldLine !== undefined && newLine !== undefined) {
      if (text.startsWith('+')) return { text, kind: 'add', newLine: newLine++ }
      if (text.startsWith('-')) return { text, kind: 'del', oldLine: oldLine++ }
      if (text.startsWith(' '))
        return { text, kind: '', oldLine: oldLine++, newLine: newLine++ }
    }
    const kind = text.startsWith('@@')
      ? 'hunk'
      : /^(?:diff --git|index |--- |\+\+\+ |new file|deleted file|similarity|rename )/.test(
            text
          )
        ? 'meta'
        : text.startsWith('+')
          ? 'add'
          : text.startsWith('-')
            ? 'del'
            : ''
    return { text, kind }
  })
}

export function DiffView({
  diff,
  untracked
}: {
  diff: string
  untracked: boolean
}) {
  const lines = formatDiff(diff)
  return (
    <div
      className="git-diff-body"
      role="region"
      tabIndex={0}
      aria-label="差异内容"
      aria-description="按 Alt 加上下方向键定位上一个或下一个差异块"
      onKeyDown={event => {
        if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key))
          return
        const rows = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>('[data-hunk]')
        )
        if (!rows.length) return
        event.preventDefault()
        const index = rows.findIndex(row => row === event.target)
        const next =
          event.key === 'ArrowDown'
            ? Math.min(rows.length - 1, index + 1)
            : index < 0
              ? rows.length - 1
              : Math.max(0, index - 1)
        rows[next].focus({ preventScroll: true })
        rows[next].scrollIntoView({ block: 'nearest' })
      }}
    >
      {lines.map(({ text, kind, oldLine, newLine }, index) => (
        <div
          tabIndex={kind === 'hunk' ? -1 : undefined}
          data-hunk={kind === 'hunk' ? index : undefined}
          className={`git-diff-line${kind ? ` git-diff-${kind}` : ''}`}
          key={index}
        >
          <span className="git-diff-number" aria-hidden="true">
            {oldLine}
          </span>
          <span className="git-diff-number" aria-hidden="true">
            {newLine}
          </span>
          <span className="min-w-0">
            {text || (untracked ? '\u00a0' : ' ')}
          </span>
        </div>
      ))}
    </div>
  )
}
