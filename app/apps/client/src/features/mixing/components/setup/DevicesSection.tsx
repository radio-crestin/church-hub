import { ConnectByAddressCard } from './ConnectByAddressCard'
import { CurrentConsoleCard } from './CurrentConsoleCard'
import { FindConsolesCard } from './FindConsolesCard'
import { PhonesCard } from './PhonesCard'
import { PracticeMixerCard } from './PracticeMixerCard'
import { PreacherChannelRow } from './PreacherChannelRow'
import { SavedConsolesCard } from './SavedConsolesCard'
import { SoloLoopCard } from './SoloLoopCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'

/** Settings › Devices: the consoles this computer knows, the preacher's channel, the chosen one's solo loop, finding or adding one, the practice mixer, then phones and tablets. */
export function DevicesSection() {
  const { status, canSetup } = useMixingConsole()
  return (
    <>
      <CurrentConsoleCard status={status} canSetup={canSetup} />
      <SavedConsolesCard canSetup={canSetup} />
      <PreacherChannelRow canSetup={canSetup} />
      <SoloLoopCard canSetup={canSetup} />
      <FindConsolesCard current={status?.console} canSetup={canSetup} />
      <ConnectByAddressCard canSetup={canSetup} />
      <PracticeMixerCard
        isInUse={status?.console?.kind === 'practice'}
        canSetup={canSetup}
      />
      <PhonesCard />
    </>
  )
}
