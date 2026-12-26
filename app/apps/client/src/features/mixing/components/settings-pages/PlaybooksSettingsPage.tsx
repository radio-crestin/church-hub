import { MixingSectionPage } from './MixingSectionPage'
import { PlaybooksSection } from '../../agents/components/playbooks/PlaybooksSection'

/** Settings › Mixing › Playbooks: step-by-step procedures an agent does with you. */
export function PlaybooksSettingsPage() {
  return (
    <MixingSectionPage
      titleKey="settingsPages.rail.playbooks"
      descriptionKey="agents.playbooks.description"
      testId="mixing-setup-playbooks"
    >
      <PlaybooksSection />
    </MixingSectionPage>
  )
}
