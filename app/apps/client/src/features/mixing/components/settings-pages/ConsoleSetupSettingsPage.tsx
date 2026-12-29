import { MixingSectionPage } from './MixingSectionPage'
import { ConsoleSetupSection } from '../../console-setup/components/ConsoleSetupSection'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { NotOnMixer } from '../NotOnMixer'

/** Settings › Mixing › Console setup: the whole console planned from the stage. */
export function ConsoleSetupSettingsPage() {
  const canPlan = useMixerTraits()?.consoleSetup !== false
  return (
    <MixingSectionPage
      titleKey="settingsPages.rail.console-setup"
      descriptionKey="consoleSetup.description"
      needsSetup
      testId="mixing-setup-console-setup"
    >
      {canPlan ? (
        <ConsoleSetupSection />
      ) : (
        <NotOnMixer feature="consoleSetup" />
      )}
    </MixingSectionPage>
  )
}
