import { ConnectByAddressCard } from './ConnectByAddressCard'
import { CurrentConsoleCard } from './CurrentConsoleCard'
import { FindConsolesCard } from './FindConsolesCard'
import { FIND_MIXER_ID } from './findMixerId'
import { PhonesCard } from './PhonesCard'
import { PracticeMixerCard } from './PracticeMixerCard'
import { PreacherChannelRow } from './PreacherChannelRow'
import { SavedConsolesCard } from './SavedConsolesCard'
import { SoloLoopCard } from './SoloLoopCard'
import { useFindMixerOnce } from './useFindMixerOnce'
import { useMixingConsole } from '../../hooks/useMixingConsole'

/** Settings › Devices: the consoles this computer knows, finding or adding one, the preacher's channel, the chosen one's solo loop, the practice mixer, then phones and tablets. */
export function DevicesSection() {
  const { status, canSetup } = useMixingConsole()
  useFindMixerOnce()
  return (
    <>
      <CurrentConsoleCard status={status} canSetup={canSetup} />
      <SavedConsolesCard canSetup={canSetup} />
      {/* On a phone, clear of the top bar and the tabs. */}
      <div id={FIND_MIXER_ID} className="scroll-mt-4 max-md:scroll-mt-32">
        <FindConsolesCard current={status?.console} canSetup={canSetup} />
      </div>
      <ConnectByAddressCard canSetup={canSetup} />
      <PreacherChannelRow canSetup={canSetup} />
      <SoloLoopCard canSetup={canSetup} />
      <PracticeMixerCard
        isInUse={status?.console?.kind === 'practice'}
        canSetup={canSetup}
      />
      <PhonesCard />
    </>
  )
}
