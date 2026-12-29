import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { restoreStore } from '../../src/store/guideStore'
import { DataWorkspaceFixture } from './data-workspace'

await restoreStore()

const root = createRoot(document.getElementById('root')!)
root.render(
  <StrictMode>
    <>
      <DataWorkspaceFixture />
    </>
  </StrictMode>
)
import.meta.hot?.dispose(() => root.unmount())
