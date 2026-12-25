import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsShell, SettingsSubpage } from '~/features/settings'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { BackButton } from '~/ui/button'
import { PageShellContext } from '~/ui/page'
import { SetupNav } from './SetupNav'
import { SetupActionsSlot } from './setupActionsSlot'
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
  // Side by side, the first section opens with no choice made; a phone's list marks none.
  const isWide = useMediaQuery('(min-width: 768px)')
  const entry =
    SETUP_SECTIONS.find((candidate) => candidate.key === section) ??
    SETUP_SECTIONS[0]
  const { Panel } = entry
  const headerActions = 'headerActions' in entry && entry.headerActions
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  // A phone's section is a page of its own: its top bar has the way back.
  const shell = isWide
    ? null
    : {
        back: (
          <BackButton
            destination={t('setup.title')}
            onClick={() =>
              navigate({ to: '/mixing', search: { view: 'settings' } })
            }
            testId="mixing-setup-back"
          />
        ),
      }

  return (
    <SettingsShell
      title={t('setup.title')}
      titleAs="h2"
      rail={<SetupNav value={section ?? (isWide ? entry.key : undefined)} />}
      showsRail={!section}
      className="min-h-0 flex-1"
      railLabel={t('setup.sections.label')}
      testId="mixing-setup"
    >
      <PageShellContext.Provider value={shell}>
        <SettingsSubpage
          title={t(`setup.sections.${entry.key}`)}
          description={t(entry.descriptionKey)}
          descriptionActions={
            headerActions && <div ref={setSlot} className="contents" />
          }
          testId={`mixing-setup-${entry.key}`}
        >
          {!canSetup && 'needsSetup' in entry && entry.needsSetup && (
            <MixingNotice testId="mixing-setup-locked">
              {t('notice.setupLocked')}
            </MixingNotice>
          )}
          <SetupActionsSlot.Provider value={headerActions ? slot : undefined}>
            <Panel />
          </SetupActionsSlot.Provider>
        </SettingsSubpage>
      </PageShellContext.Provider>
    </SettingsShell>
  )
}
