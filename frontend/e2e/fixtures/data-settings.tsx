import { createRoot } from 'react-dom/client'
import { AppSettingsPanel } from '../../src/components/AppSettingsPanel'
import '../../src/styles.css'

createRoot(document.getElementById('root')!).render(
  <>
    <AppSettingsPanel id="settings-test" open title="设置" onClose={() => {}} />
  </>
)
