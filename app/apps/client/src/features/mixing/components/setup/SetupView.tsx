import { useTranslation } from 'react-i18next'

import { ConnectByAddressCard } from './ConnectByAddressCard'
import { CurrentConsoleCard } from './CurrentConsoleCard'
import { FindConsolesCard } from './FindConsolesCard'
import { PracticeMixerCard } from './PracticeMixerCard'
import { PreacherChannelCard } from './PreacherChannelCard'
import { SavedConsolesCard } from './SavedConsolesCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { MixingNotice } from '../MixingNotice'

interface SetupViewProps {
  /** Opens the Timeline, where a backup's comparison shows. */
  onShowComparison: () => void
}

/** Setup: the consoles this computer knows (each with its backups), finding or adding one, the practice mixer, and the preacher's channel. */
export function SetupView({ onShowComparison }: SetupViewProps) {
  const { t } = useTranslation('mixing')
  const { status, canSetup } = useMixingConsole()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin">
      {!canSetup && (
        <MixingNotice testId="mixing-setup-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      <CurrentConsoleCard status={status} canSetup={canSetup} />
      <SavedConsolesCard
        canSetup={canSetup}
        onShowComparison={onShowComparison}
      />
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
