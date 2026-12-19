import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import { mixingRequest } from '../../service/mixingRequest'

interface InitialiseConsoleProps {
  /** The mixer's name, typed to confirm. */
  mixerName: string
  disabled?: boolean
}

/**
 * X AIR Edit's Initialize: the console back to its factory mix, once the
 * mixer's name is typed. A backup is kept first; Undo puts the mix back.
 */
export function InitialiseConsole({
  mixerName,
  disabled,
}: InitialiseConsoleProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const initialise = useMixingMutation(async (_: undefined) => {
    const result = await mixingRequest<{ groupId: string | null }>(
      'console-initialise',
      { confirmName: mixerName },
    )
    const { groupId } = result
    showToast(
      t('routingFx.preferences.initialise.done'),
      'success',
      groupId
        ? {
            action: {
              label: t('changes.undo'),
              onClick: () => undo.mutate({ target: { groupId } }),
            },
          }
        : undefined,
    )
    return result
  }, 'mixing-write')
  const close = () => {
    setAsking(false)
    setTyped('')
  }

  return (
    <>
      <Button
        variant="danger"
        className="h-11 md:h-8"
        disabled={disabled || initialise.isPending}
        onClick={() => setAsking(true)}
        data-testid="mixing-preferences-initialise"
      >
        {t('routingFx.preferences.initialise.button')}
      </Button>
      <ConfirmModal
        isOpen={asking}
        title={t('routingFx.preferences.initialise.title')}
        message={t('routingFx.preferences.initialise.message', {
          name: mixerName,
        })}
        confirmLabel={t('routingFx.preferences.initialise.confirm')}
        variant="danger"
        isLoading={typed.trim() !== mixerName}
        onConfirm={() => {
          initialise.mutate(undefined)
          close()
        }}
        onCancel={close}
        testId="mixing-preferences-initialise-dialog"
      >
        <label className="flex flex-col gap-1 text-sm text-fg-label">
          {t('routingFx.preferences.initialise.typeName')}
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            data-testid="mixing-preferences-initialise-name"
            className="h-9 w-full rounded-lg border border-line bg-field px-2 text-sm text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
          />
        </label>
      </ConfirmModal>
    </>
  )
}
