import { MonitorSmartphone } from 'lucide-react'

import { ConnectByAddressCard } from './ConnectByAddressCard'
import { CurrentConsoleCard } from './CurrentConsoleCard'
import { FindConsolesCard } from './FindConsolesCard'
import { PracticeMixerCard } from './PracticeMixerCard'
import { SavedConsolesCard } from './SavedConsolesCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { Place } from '../places/Place'

/** Settings › Devices: the consoles this computer knows, finding or adding one, the practice mixer, then phones and tablets. */
export function DevicesSection() {
  const { status, canSetup } = useMixingConsole()
  return (
    <>
      <CurrentConsoleCard status={status} canSetup={canSetup} />
      <SavedConsolesCard canSetup={canSetup} />
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <FindConsolesCard current={status?.console} canSetup={canSetup} />
        <ConnectByAddressCard canSetup={canSetup} />
      </div>
      <PracticeMixerCard
        isInUse={status?.console?.kind === 'practice'}
        canSetup={canSetup}
      />
      <Place place="phones" icon={MonitorSmartphone} />
    </>
  )
}
