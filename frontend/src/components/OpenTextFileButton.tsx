import { FileText } from 'lucide-react'
import { Button } from './Button'

export function OpenTextFileButton({ file, onOpen }: { file: string; onOpen: () => void }) {
  return (
    <Button type="button" size="sm" title={`在资源管理器中编辑 ${file}`} onClick={onOpen}>
      <FileText className="size-3.5" aria-hidden="true" />
      文本
    </Button>
  )
}
