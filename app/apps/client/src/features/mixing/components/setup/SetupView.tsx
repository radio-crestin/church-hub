import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { SettingsShell, SettingsSubpage } from '~/features/settings'
import { BackButton } from '~/ui/button'
import { SetupNav } from './SetupNav'
import { SETUP_SECTIONS, type SetupSection } from './setupSections'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { MixingNotice } from '../MixingNotice'

/**
 * Setup in Settings' look (SETUP_SECTIONS): the rail on the left, the open
 * section beside it with its title and cards. On a phone it is master-detail:
 * the rail until a section is chosen, then the section with a way back.
 */
export function SetupView({ section }: { section: SetupSection | undefined }) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { canSetup } = useMixingConsole()
  const entry =
    SETUP_SECTIONS.find((candidate) => candidate.key === section) ??
    SETUP_SECTIONS[0]
  const { Panel } = entry

  return (
    <SettingsShell
      title={t('setup.title')}
      titleAs="h2"
      rail={<SetupNav value={section ?? entry.key} />}
      showsRail={!section}
      className="min-h-0 flex-1"
      railLabel={t('setup.sections.label')}
      testId="mixing-setup"
    >
      <div className="mb-4 md:hidden">
        <BackButton
          destination={t('setup.title')}
          onClick={() => navigate({ to: '/mixing', search: { view: 'setup' } })}
          testId="mixing-setup-back"
          className="-ml-2"
        />
      </div>
      <SettingsSubpage
        title={t(`setup.sections.${entry.key}`)}
        description={t(entry.descriptionKey)}
        testId={`mixing-setup-${entry.key}`}
      >
        {!canSetup && 'needsSetup' in entry && entry.needsSetup && (
          <MixingNotice testId="mixing-setup-locked">
            {t('notice.setupLocked')}
          </MixingNotice>
        )}
        <Panel />
      </SettingsSubpage>
    </SettingsShell>
  )
}
