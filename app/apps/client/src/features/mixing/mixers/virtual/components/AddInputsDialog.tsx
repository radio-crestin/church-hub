import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { InputPicker } from './InputPicker'
import { useBroadcastAction } from '../../../broadcast/hooks/useBroadcastAction'
import type { Strip } from '../../../broadcast/types'
import { HostFxDialog } from '../../../hostfx/components/HostFxDialog'
import { useMixerInputs } from '../hooks/useMixerInputs'
import type { ChosenInput, InputSelection } from '../types'
import { chosenInputs } from '../utils/chosenInputs'
import { takenInputs } from '../utils/takenInputs'

interface AddInputsDialogProps {
  /** The mixer's channels now. */
  channels: Strip[]
  onClose: () => void
}

/** Adds sounds to the desk's virtual mixer: each input chosen becomes a channel, heard at once while the mixer plays. */
export function AddInputsDialog({ channels, onClose }: AddInputsDialogProps) {
  const { t } = useTranslation('mixing')
  const found = useMixerInputs()
  const add = useBroadcastAction<{ inputs: ChosenInput[] }>(
    'broadcast_channel_add',
  )
  const [selection, setSelection] = useState<InputSelection>({})
  const taken = takenInputs(channels)
  const chosen = chosenInputs(selection, found.inputs ?? [])
  return (
    <HostFxDialog
      title={t('virtual.add.title')}
      onClose={onClose}
      testId="virtual-add-inputs"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('virtual.cancel')}
          </Button>
          <Button
            disabled={add.isPending || chosen.length === 0}
            onClick={() => add.run({ inputs: chosen }, onClose)}
            data-testid="virtual-add-inputs-add"
          >
            {t('virtual.add.add')}
          </Button>
        </>
      }
    >
      <InputPicker
        found={found}
        selection={selection}
        onChange={setSelection}
        taken={taken}
      />
    </HostFxDialog>
  )
}
