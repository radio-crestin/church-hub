import { useTranslation } from 'react-i18next'

import { ConnectByAddressCard } from './ConnectByAddressCard'
import { CurrentConsoleCard } from './CurrentConsoleCard'
import { FindConsolesCard } from './FindConsolesCard'
import { PracticeMixerCard } from './PracticeMixerCard'
import { PreacherChannelCard } from './PreacherChannelCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { MixingNotice } from '../MixingNotice'

/** Which mixer this computer uses: find one, type its address, or use the practice mixer. */
export function SetupTab() {
  const { t } = useTranslation('mixing')
  const { status, canSetup } = useMixingConsole()

  return (
    <div className="flex flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin">
      {!canSetup && (
        <MixingNotice testId="mixing-setup-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      <CurrentConsoleCard status={status} canSetup={canSetup} />
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <FindConsolesCard current={status?.console} canSetup={canSetup} />
        <ConnectByAddressCard canSetup={canSetup} />
      </div>
      <PreacherChannelCard canSetup={canSetup} />
      <PracticeMixerCard
        isInUse={status?.console?.kind === 'practice'}
        canSetup={canSetup}
      />
    </div>
  )
}
