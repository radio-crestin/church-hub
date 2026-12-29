import { useNavigate } from '@tanstack/react-router'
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
  onAddingChange: (isAdding: boolean) => Promise<void>
}

/** Settings › Mixing › Devices: the mixers this computer knows, and one Add button. */
export function MixersSettingsPage({
  isAdding,
  onAddingChange,
}: MixersSettingsPageProps) {
  const { t } = useTranslation('mixing')
  const canSetup = usePermissions().hasPermission('mixing.setup')
  const navigate = useNavigate()
  const { data } = useMixers()
  const { data: status } = useMixingStatus()
  // A virtual mixer is there from the start: the way to the first real one stays in sight beside it.
  const hasConsole = data?.some((mixer) => mixer.console)
  const addButton = canSetup && (
    <Button
      size="sm"
      onClick={() => void onAddingChange(true)}
      data-testid="mixers-add"
    >
      <Plus strokeWidth={1.75} className="h-4 w-4" aria-hidden />
      {t('mixersPage.add')}
    </Button>
  )

  return (
    <SettingsSubpage
      title={t('settingsPages.rail.devices')}
      actions={hasConsole ? addButton : undefined}
      testId="mixing-settings-devices"
    >
      {!canSetup && (
        <MixingNotice testId="mixing-setup-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      {data && data.length > 0 && (
        <ul
          data-testid="mixers-list"
          className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel"
        >
          {data.map((mixer) => (
            <MixerListRow
              key={mixer.id}
              mixer={mixer}
              isConnecting={
                status?.state === 'connecting' || status?.state === 'reading'
              }
              canSetup={canSetup}
            />
          ))}
        </ul>
      )}
      {hasConsole === false && (
        <EmptyState
          icon={SlidersHorizontal}
          title={t('mixersPage.emptyTitle')}
          hint={t('mixersPage.emptyHint')}
          panel
          testId="mixers-empty"
          action={addButton}
        />
      )}
      {isAdding && canSetup && (
        <AddMixerWindow
          onClose={() => void onAddingChange(false)}
          onVirtualMade={async (mixerId) => {
            // Closed first, so the way back leads to the list, not to this window.
            await onAddingChange(false)
            await navigate({
              to: '/settings/mixing/devices/$mixerId',
              params: { mixerId },
            })
          }}
        />
      )}
    </SettingsSubpage>
  )
}
