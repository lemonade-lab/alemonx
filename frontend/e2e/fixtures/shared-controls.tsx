import { createRoot } from 'react-dom/client'
import { Button } from '../../src/components/Button'
import { TextInput, NativeSelect } from '../../src/components/ui/fields'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger
} from '../../src/components/ui/dialog'
import { navigateMenu } from '../../src/components/ui/menuNavigation'
import '../../src/styles.css'

export function SharedControls() {
  return (
    <main className="p-6">
      <h1>工作台设置</h1>
      <label>
        项目名
        <TextInput defaultValue="demo" />
      </label>
      <label>
        环境
        <NativeSelect>
          <option>本地</option>
          <option value="远程">Remote（远程）</option>
        </NativeSelect>
      </label>
      <div role="menu" aria-label="项目操作" onKeyDown={navigateMenu}>
        <Button role="menuitem">查看</Button>
        <Button role="menuitem" disabled>
          删除
        </Button>
        <Button role="menuitem">导出</Button>
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <Button>编辑</Button>
        </DialogTrigger>
        <DialogContent className="bg-white p-8 text-black">
          <DialogTitle>编辑配置</DialogTitle>
          <DialogDescription>修改项目名称</DialogDescription>
          <label>
            新名称
            <TextInput />
          </label>
        </DialogContent>
      </Dialog>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<SharedControls />)
