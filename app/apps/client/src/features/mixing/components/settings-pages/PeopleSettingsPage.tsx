import { MixingSectionPage } from './MixingSectionPage'
import { PeopleSection } from '../../people/components/PeopleSection'

/** Settings › Mixing › People and bands: who sings, plays and preaches. */
export function PeopleSettingsPage() {
  return (
    <MixingSectionPage
      titleKey="settingsPages.rail.people"
      descriptionKey="people.description"
      needsSetup
      headerActions
      testId="mixing-setup-people"
    >
      <PeopleSection />
    </MixingSectionPage>
  )
}
