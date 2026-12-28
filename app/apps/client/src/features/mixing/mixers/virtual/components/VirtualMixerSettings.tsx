import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CommitInput } from '~/ui/input'
import { ConfirmModal } from '~/ui/modal'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import type { Mixer } from '../../types'
import { useVirtualMixerActions } from '../hooks/useVirtualMixerActions'
import { mixerName } from '../utils/mixerName'

interface VirtualMixerSettingsProps {
  mixer: Mixer
  onRemoved: () => void
}

/** A virtual mixer's own settings: its name, and removing it with everything on it. */
export function VirtualMixerSettings({
  mixer,
  onRemoved,
}: VirtualMixerSettingsProps) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const { isPending, rename, remove } = useVirtualMixerActions()
  const [isAsking, setIsAsking] = useState(false)
  const name = mixerName(mixer, t)
  return (
    <div className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-fg-label">{t('virtual.name')}</span>
        <CommitInput
          value={name}
          maxLength={80}
          disabled={!canSetup || isPending}
          onCommit={(next) => rename(mixer.id, next)}
          testId="virtual-mixer-name"
        />
      </label>
      {canSetup ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="min-w-0 flex-1 basis-56 text-sm text-fg-hint">
            {t('virtual.settings.removeHint')}
          </p>
          <Button
            variant="danger"
            disabled={isPending}
            onClick={() => setIsAsking(true)}
            data-testid="virtual-mixer-remove"
          >
            {t('virtual.settings.remove')}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-fg-hint">
          {t('virtual.settings.needsSetup')}
        </p>
      )}
      <ConfirmModal
        isOpen={isAsking}
        variant="danger"
        title={t('virtual.settings.removeTitle', { name })}
        message={t(
          mixer.virtual?.enabled
            ? 'virtual.settings.removePlaying'
            : 'virtual.settings.removeMessage',
        )}
        confirmLabel={t('virtual.settings.remove')}
        cancelLabel={t('virtual.cancel')}
        isLoading={isPending}
        onCancel={() => setIsAsking(false)}
        onConfirm={() =>
          remove(mixer.id, name, () => {
            setIsAsking(false)
            onRemoved()
          })
        }
        testId="virtual-mixer-remove-confirm"
      />
    </div>
  )
}
