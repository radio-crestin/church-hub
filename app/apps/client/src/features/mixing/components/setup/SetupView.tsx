import { useTranslation } from 'react-i18next'

import { SetupNav } from './SetupNav'
import { SETUP_SECTIONS, type SetupSection } from './setupSections'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { MixingNotice } from '../MixingNotice'

interface SetupViewProps {
  section: SetupSection
  onSection: (section: SetupSection) => void
}

/**
 * Setup in sections (SETUP_SECTIONS): the list on the left (a row of chips
 * on a phone), the open section beside it, left-aligned.
 */
export function SetupView({ section, onSection }: SetupViewProps) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const entry =
    SETUP_SECTIONS.find((candidate) => candidate.key === section) ??
    SETUP_SECTIONS[0]
  const { Panel } = entry

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-3 md:flex-row md:gap-5">
      <SetupNav value={entry.key} onChange={onSection} />
      <section
        aria-label={t(`setup.sections.${entry.key}`)}
        data-testid={`mixing-setup-${entry.key}`}
        className={`flex min-w-0 flex-1 flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin ${'wide' in entry && entry.wide ? 'max-w-7xl' : 'max-w-4xl'}`}
      >
        {!canSetup && 'needsSetup' in entry && entry.needsSetup && (
          <MixingNotice testId="mixing-setup-locked">
            {t('notice.setupLocked')}
          </MixingNotice>
        )}
        <Panel />
      </section>
    </div>
  )
}
