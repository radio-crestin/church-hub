import { BookOpenCheck, MonitorSmartphone, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConnectByAddressCard } from './ConnectByAddressCard'
import { CurrentConsoleCard } from './CurrentConsoleCard'
import { FindConsolesCard } from './FindConsolesCard'
import { MixingSettings } from './MixingSettings'
import { PracticeMixerCard } from './PracticeMixerCard'
import { PreacherChannelCard } from './PreacherChannelCard'
import { SavedConsolesCard } from './SavedConsolesCard'
import { SetupNav } from './SetupNav'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { SetupSection } from '../../types'
import { MixingNotice } from '../MixingNotice'
import { Place } from '../places/Place'

interface SetupViewProps {
  section: SetupSection
  onSection: (section: SetupSection) => void
  /** Opens Changes, where a backup's comparison shows. */
  onShowComparison: () => void
}

/**
 * Setup in sections: the devices (consoles, phones and tablets), safety,
 * playbooks, terminals and this device's Mixing settings. Each saved console
 * lists its backups. The sections on the
 * left (a row of chips on a phone), the open one beside them.
 */
export function SetupView({
  section,
  onSection,
  onShowComparison,
}: SetupViewProps) {
  const { t } = useTranslation('mixing')
  const { status, canSetup } = useMixingConsole()

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-3 md:flex-row md:gap-5">
      <SetupNav value={section} onChange={onSection} />
      <section
        aria-label={t(`setup.sections.${section}`)}
        data-testid={`mixing-setup-${section}`}
        className="flex min-w-0 max-w-4xl flex-1 flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin"
      >
        {!canSetup && section !== 'settings' && (
          <MixingNotice testId="mixing-setup-locked">
            {t('notice.setupLocked')}
          </MixingNotice>
        )}
        {section === 'devices' && (
          <>
            <CurrentConsoleCard status={status} canSetup={canSetup} />
            <SavedConsolesCard
              canSetup={canSetup}
              onShowComparison={onShowComparison}
            />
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
        )}
        {section === 'safety' && <PreacherChannelCard canSetup={canSetup} />}
        {section === 'playbooks' && (
          <Place place="playbooks" icon={BookOpenCheck} />
        )}
        {section === 'terminals' && (
          <Place place="terminals" icon={SquareTerminal} />
        )}
        {section === 'settings' && <MixingSettings />}
      </section>
    </div>
  )
}
