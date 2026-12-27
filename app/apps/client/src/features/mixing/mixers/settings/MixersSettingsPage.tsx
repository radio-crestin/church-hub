import { Plus, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { AddMixerWindow } from './add/AddMixerWindow'
import { MixerListRow } from './MixerListRow'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingStatus } from '../../hooks/useMixingStatus'
import { useMixers } from '../hooks/useMixers'

interface MixersSettingsPageProps {
  /** The Add window is open (`?add=true`). */
  isAdding: boolean
  onAddingChange: (isAdding: boolean) => void
}

/** Settings › Mixing › Devices: the mixers this computer knows, and one Add button. */
export function MixersSettingsPage({
  isAdding,
  onAddingChange,
}: MixersSettingsPageProps) {
  const { t } = useTranslation('mixing')
  const canSetup = usePermissions().hasPermission('mixing.setup')
  const { data } = useMixers()
  const { data: status } = useMixingStatus()
  const mixers = data?.filter((mixer) => mixer.console)
  const addButton = canSetup && (
    <Button
      size="sm"
      onClick={() => onAddingChange(true)}
      data-testid="mixers-add"
    >
      <Plus strokeWidth={1.75} className="h-4 w-4" aria-hidden />
      {t('mixersPage.add')}
    </Button>
  )

  return (
    <SettingsSubpage
      title={t('settingsPages.rail.devices')}
      actions={mixers?.length ? addButton : undefined}
      testId="mixing-settings-devices"
    >
      {!canSetup && (
        <MixingNotice testId="mixing-setup-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      {mixers?.length === 0 && (
        <EmptyState
          icon={SlidersHorizontal}
          title={t('mixersPage.emptyTitle')}
          hint={t('mixersPage.emptyHint')}
          panel
          testId="mixers-empty"
          action={addButton}
        />
      )}
      {mixers && mixers.length > 0 && (
        <ul
          data-testid="mixers-list"
          className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel"
        >
          {mixers.map((mixer) => (
            <MixerListRow
              key={mixer.id}
              mixer={mixer}
              isConnecting={status?.state === 'connecting'}
              canSetup={canSetup}
            />
          ))}
        </ul>
      )}
      {isAdding && canSetup && (
        <AddMixerWindow onClose={() => onAddingChange(false)} />
      )}
    </SettingsSubpage>
  )
}
