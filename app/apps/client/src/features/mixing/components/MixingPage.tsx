import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { Page, PageHeader } from '~/ui/page'
import { ChangesButton } from './changes/ChangesButton'
import { ChangesDrawer } from './changes/ChangesDrawer'
import { MixingTabs } from './MixingTabs'
import { MixerTab } from './mixer/MixerTab'
import { ServiceTab } from './service/ServiceTab'
import { SetupTab } from './setup/SetupTab'
import type { LayerRef, MixingTab } from '../types'

interface MixingPageProps {
  tab: MixingTab
  /** The Mixer tab's scene, song or default mix. */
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
      <div className="shrink-0">
        <MixingTabs value={tab} onChange={onTabChange} />
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        <div
          id="mixing-tabpanel"
          role="tabpanel"
          aria-labelledby={`mixing-tab-${tab}`}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {tab === 'service' && <ServiceTab onOpenSetup={openSetup} />}
          {tab === 'mixer' && (
            <MixerTab
              layer={layer}
              onLayerChange={(next) => onNavigate('mixer', next)}
              onOpenSetup={openSetup}
            />
          )}
          {tab === 'setup' && <SetupTab />}
        </div>
        {showChanges && <ChangesDrawer onClose={() => setShowChanges(false)} />}
      </div>
    </Page>
  )
}
