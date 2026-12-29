import { useWorkbench } from '../../src/store/guideStore'
import { type RootState } from '../../src/store/guideStore'
import { setDataTab } from '../../src/store/dataStore'
import { SidebarWindow } from '../../src/components/SidebarWindow'
import { dataNavigation } from '../../src/components/data/dataNavigation'
import DataWorkspace from '../../src/components/data/DataWorkspace'
import '../../src/styles.css'

export function DataWorkspaceFixture() {
  const tab = useWorkbench((state: RootState) => state.dataPreferences.tab)

  return (
    <SidebarWindow
      id="data-test"
      open
      title="数据"
      sidebarAriaLabel="数据导航"
      items={dataNavigation}
      activeItem={tab}
      onActiveItemChange={item => setDataTab(item)}
      onClose={() => {}}
      width={1080}
      height={720}
    >
      <DataWorkspace />
    </SidebarWindow>
  )
}
