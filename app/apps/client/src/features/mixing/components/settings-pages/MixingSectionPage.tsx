import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useSlot } from '~/features/kept-pages/hooks/useSlot'
import { SettingsSubpage } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { MixingNotice } from '../MixingNotice'
import { SetupActionsSlot } from '../setup/setupActionsSlot'

interface MixingSectionPageProps {
  /** Its name's and its description's keys (`mixing` namespace). */
  titleKey: string
  descriptionKey: string
  /** It changes the mixer's setup: who may not gets the "ask someone who may" notice above it. */
  needsSetup?: boolean
  /** Its add buttons (SetupToolbar) sit in its header, right of its title. */
  headerActions?: boolean
  testId: string
  children: ReactNode
}

/** A page of Settings › Mixing that holds one of its sections (the stage, the people, the playbooks). */
export function MixingSectionPage({
  titleKey,
  descriptionKey,
  needsSetup,
  headerActions,
  testId,
  children,
}: MixingSectionPageProps) {
  const { t } = useTranslation('mixing')
  const canSetup = usePermissions().hasPermission('mixing.setup')
  const [slot, slotRef] = useSlot()

  return (
    <SettingsSubpage
      title={t(titleKey)}
      description={t(descriptionKey)}
      descriptionActions={
        headerActions && <div ref={slotRef} className="contents" />
      }
      testId={testId}
    >
      {!canSetup && needsSetup && (
        <MixingNotice testId="mixing-setup-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      <SetupActionsSlot.Provider value={headerActions ? slot : undefined}>
        {children}
      </SetupActionsSlot.Provider>
    </SettingsSubpage>
  )
}
