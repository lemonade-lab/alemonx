import { createRoot } from 'react-dom/client'
import { WorkbenchRouter } from '../../src/lib/router'
import { Dashboard } from '../../src/components/Dashboard'
import '../../src/styles.css'

const noop = () => {}
createRoot(document.getElementById('root')!).render(
  <>
    <WorkbenchRouter memory>
      <Dashboard
        report={{ checks: [] }}
        checking={false}
        error=""
        defaultPage="robot"
        onCreateRobot={noop}
        onOpenGuide={noop}
        onOpenSettings={noop}
        onClearError={noop}
        onCheck={noop}
        onFix={noop}
      />
    </WorkbenchRouter>
  </>
)
