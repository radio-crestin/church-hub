import { MixingSectionPage } from './MixingSectionPage'
import { StageSection } from '../../stage/components/StageSection'

/** Settings › Mixing › Stage: what is plugged into each input, and who stands there. */
export function StageSettingsPage() {
  return (
    <MixingSectionPage
      titleKey="settingsPages.rail.stage"
      descriptionKey="stage.description"
      needsSetup
      headerActions
      testId="mixing-setup-stage"
    >
      <StageSection />
    </MixingSectionPage>
  )
}
