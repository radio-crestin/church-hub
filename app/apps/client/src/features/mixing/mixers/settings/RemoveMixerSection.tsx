import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { forgetSavedConsole } from '../../service/forgetSavedConsole'
import type { SavedConsole } from '../../types'

interface RemoveMixerSectionProps {
  saved: SavedConsole
  onRemoved: () => void
}

/** Takes a mixer off the list, once confirmed. */
export function RemoveMixerSection({
  saved,
  onRemoved,
}: RemoveMixerSectionProps) {
  const { t } = useTranslation('mixing')
  // Leaves the page before the list is read again: without the mixer in it,
  // this section is gone, and an onSuccess of its own would never run.
  const forget = useMixingMutation(async (id: string) => {
    await forgetSavedConsole(id)
    onRemoved()
  }, 'consoles')
  const [asking, setAsking] = useState(false)
  // A demo is never found on the network, nor by an address.
  const hint = t(
    saved.kind === 'practice'
      ? 'mixersPage.removeDemoHint'
      : 'setup.consoles.forgetMessage',
  )

  return (
    <SettingsSection
      title={t('mixersPage.remove')}
      description={hint}
      testId="mixer-remove"
      actions={
        <Button
          variant="danger"
          size="sm"
          disabled={forget.isPending}
          onClick={() => setAsking(true)}
          data-testid="mixer-remove-button"
        >
          {t('mixersPage.remove')}
        </Button>
      }
    >
      <ConfirmModal
        isOpen={asking}
        title={t('mixersPage.removeTitle', { name: saved.name })}
        message={saved.active ? t('setup.consoles.forgetActive') : hint}
        confirmLabel={t('mixersPage.remove')}
        variant="danger"
        isLoading={forget.isPending}
        onConfirm={() => {
          setAsking(false)
          forget.mutate(saved.id)
        }}
        onCancel={() => setAsking(false)}
        testId="mixer-remove-confirm"
      />
    </SettingsSection>
  )
}
