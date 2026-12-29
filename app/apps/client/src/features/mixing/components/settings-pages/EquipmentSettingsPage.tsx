import { MixingSectionPage } from './MixingSectionPage'
import { EquipmentSection } from '../../equipment/components/EquipmentSection'

/** Settings › Mixing › Equipment: the microphones and how each one sounds. */
export function EquipmentSettingsPage() {
  return (
    <MixingSectionPage
      titleKey="settingsPages.rail.equipment"
      descriptionKey="equipment.description"
      needsSetup
      headerActions
      testId="mixing-setup-equipment"
    >
      <EquipmentSection />
    </MixingSectionPage>
  )
}
