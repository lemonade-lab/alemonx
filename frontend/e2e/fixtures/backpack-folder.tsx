import { createRoot } from 'react-dom/client'
import { BackpackFolderInstall } from '../../src/components/BackpackFolderInstall'
import '../../src/styles.css'

const root = createRoot(document.getElementById('root')!)
root.render(<><BackpackFolderInstall root="/mock/robot" onInstalled={() => { document.title = '安装后已刷新' }} /></>)
import.meta.hot?.dispose(() => root.unmount())
