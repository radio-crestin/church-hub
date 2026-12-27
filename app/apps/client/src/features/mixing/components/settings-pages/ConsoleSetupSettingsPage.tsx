import { MixingSectionPage } from './MixingSectionPage'
import { ConsoleSetupSection } from '../../console-setup/components/ConsoleSetupSection'

/** Settings › Mixing › Console setup: the whole console planned from the stage. */
export function ConsoleSetupSettingsPage() {
  return (
    <MixingSectionPage
      titleKey="settingsPages.rail.console-setup"
      descriptionKey="consoleSetup.description"
      needsSetup
      testId="mixing-setup-console-setup"
    >
      <ConsoleSetupSection />
    </MixingSectionPage>
  )
}
