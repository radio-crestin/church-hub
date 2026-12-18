import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Checkbox } from '~/ui/checkbox'
import { DeviceField } from './DeviceField'
import { MixingNotice } from '../../../components/MixingNotice'
import type { CaptureSetup } from '../../capture/types'
import { useInputDevices } from '../../hooks/useInputDevices'
import { useRoomAction } from '../../hooks/useRoomAction'
import { CommitField } from '../fields/CommitField'
import { NumberField } from '../fields/NumberField'

interface MicSetupFormProps {
  /** The setup to change; none adds one. */
  setup?: CaptureSetup
  onSaved: (setupId: string) => void
  onCancel?: () => void
}

const DEFAULT_MIC = 'Behringer ECM8000'
/** What the console's USB audio is called when the computer's devices can't be listed. */
const FALLBACK_DEVICE = 'X-USB'

/** A measurement mic plugged into a console input: its model, phantom power and the input, saved as a capture setup. */
export function MicSetupForm({ setup, onSaved, onCancel }: MicSetupFormProps) {
  const { t } = useTranslation('mixing')
  const save = useRoomAction<object, CaptureSetup>('capture_save_setup')
  const [mic, setMic] = useState(setup?.mic.name ?? DEFAULT_MIC)
  const [phantom, setPhantom] = useState(setup?.mic.needsPhantom ?? true)
  const [input, setInput] = useState(setup?.mixer?.input ?? 16)
  const devices = useInputDevices(true)
  const [device, setDevice] = useState(setup?.computer.inputDevice)
  const inputDevice = device ?? devices?.[0]?.name ?? FALLBACK_DEVICE

  const submit = () =>
    save.mutate(
      {
        ...(setup && { setupId: setup.id }),
        name: t('rooms.measure.mic.setupName', { mic, input }),
        mic: { name: mic, connection: 'xlr', needsPhantom: phantom },
        route: 'mixer',
        mixer: { input, gainDb: setup?.mixer?.gainDb ?? 30 },
        computer: { inputDevice },
      },
      { onSuccess: (saved) => onSaved(saved.id) },
    )

  return (
    <div className="flex flex-col gap-3" data-testid="room-mic-form">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <CommitField
          label={t('rooms.measure.mic.model')}
          value={mic}
          onCommit={setMic}
          disabled={false}
          testId="room-mic-model"
        />
        <NumberField
          label={t('rooms.measure.mic.input')}
          value={input}
          onCommit={setInput}
          disabled={false}
          suffix=""
          decimals={0}
          min={1}
          max={32}
          testId="room-mic-input"
        />
      </div>
      <DeviceField devices={devices} value={inputDevice} onChange={setDevice} />
      <Checkbox
        checked={phantom}
        onCheckedChange={setPhantom}
        label={t('rooms.measure.mic.needsPhantom')}
      />
      {save.error && (
        <MixingNotice testId="room-mic-form-error">
          {save.error.message}
        </MixingNotice>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="max-md:h-11"
          onClick={submit}
          disabled={save.isPending}
          data-testid="room-mic-save"
        >
          {t('rooms.measure.mic.save')}
        </Button>
        {onCancel && (
          <Button
            variant="secondary"
            size="sm"
            className="max-md:h-11"
            onClick={onCancel}
            data-testid="room-mic-cancel"
          >
            {t('rooms.measure.mic.cancel')}
          </Button>
        )}
      </div>
    </div>
  )
}
