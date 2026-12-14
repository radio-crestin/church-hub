import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { Page, PageHeader } from '~/ui/page'
import { ChangesButton } from './changes/ChangesButton'
import { ChangesDrawer } from './changes/ChangesDrawer'
import { MixingStateBar } from './MixingStateBar'
import { MixingTabs } from './MixingTabs'
import { MixerTab } from './mixer/MixerTab'
import { MixesTab } from './mixes/MixesTab'
import { ServiceTab } from './service/ServiceTab'
import { SetupTab } from './setup/SetupTab'
import type { LayerRef, MixingTab } from '../types'

interface MixingPageProps {
  tab: MixingTab
  /** The Mixes tab's layer. */
  layer: LayerRef | undefined
  onNavigate: (tab: MixingTab, layer?: LayerRef) => void
}

/** Mixing: the sound console, with the service's strips first and the mixer's setup last. */
export function MixingPage(props: MixingPageProps) {
  return (
    <PagePermissionGuard permission="mixing.view">
      <MixingPageContent {...props} />
    </PagePermissionGuard>
  )
}

function MixingPageContent({ tab, layer, onNavigate }: MixingPageProps) {
  const onTabChange = (next: MixingTab) => onNavigate(next)
  const { t } = useTranslation('mixing')
  const openSetup = () => onTabChange('setup')
  const [showChanges, setShowChanges] = usePersistedBoolean(
    'mixing-changes-open',
    false,
  )

  return (
    <Page testId="mixing-page">
      <PageHeader
        title={t('title')}
        actions={
          <ChangesButton
            isOpen={showChanges}
            onToggle={() => setShowChanges(!showChanges)}
          />
        }
      />
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <MixingTabs value={tab} onChange={onTabChange} />
        <div className="min-w-0 flex-1 basis-64">
          <MixingStateBar onOpenLayer={(next) => onNavigate('mixes', next)} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        <div
          id="mixing-tabpanel"
          role="tabpanel"
          aria-labelledby={`mixing-tab-${tab}`}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {tab === 'service' && <ServiceTab onOpenSetup={openSetup} />}
          {tab === 'mixer' && <MixerTab onOpenSetup={openSetup} />}
          {tab === 'mixes' && (
            <MixesTab
              layer={layer}
              onLayerChange={(next) => onNavigate('mixes', next)}
            />
          )}
          {tab === 'setup' && <SetupTab />}
        </div>
        {showChanges && <ChangesDrawer onClose={() => setShowChanges(false)} />}
      </div>
    </Page>
  )
}
