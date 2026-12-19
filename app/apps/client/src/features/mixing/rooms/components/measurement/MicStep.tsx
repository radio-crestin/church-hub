import { CircleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { MicSetupForm } from './MicSetupForm'
import { StepCard } from './StepCard'
import { MixingNotice } from '../../../components/MixingNotice'
import type { CaptureSetup } from '../../capture/types'
import { useRoomAction } from '../../hooks/useRoomAction'

interface MicStepProps {
  setups: CaptureSetup[]
  setup: CaptureSetup | undefined
  onPick: (setupId: string) => void
  canSetup: boolean
  canControl: boolean
}

/** Step 1: the measurement mic, the console input it is plugged into, and that input set up for it and put back. */
export function MicStep({
  setups,
  setup,
  onPick,
  canSetup,
  canControl,
}: MicStepProps) {
  const { t } = useTranslation('mixing')
  const selectId = useId()
  const [editing, setEditing] = useState(false)
  const configure = useRoomAction<object>('capture_configure_mixer_input')
  const restore = useRoomAction<object>('capture_restore_mixer_input')
  const pending = configure.isPending || restore.isPending
  const error = configure.error ?? restore.error
  const mixer = setup?.mixer

  return (
    <StepCard
      number={1}
      title={t('rooms.measure.mic.title')}
      hint={t('rooms.measure.mic.hint')}
      testId="room-measure-mic"
    >
      {setups.length > 1 && setup && !editing && (
        <div className="flex max-w-sm flex-col gap-1.5">
          <Label htmlFor={selectId}>{t('rooms.measure.mic.setup')}</Label>
          <NativeSelect
            id={selectId}
            value={setup.id}
            options={setups.map((s) => ({ value: s.id, label: s.name }))}
            onChange={onPick}
            testId="room-mic-setup"
          />
        </div>
      )}
      {(!setup || editing) &&
        (canSetup ? (
          <MicSetupForm
            setup={editing ? setup : undefined}
            onSaved={(id) => {
              setEditing(false)
              onPick(id)
            }}
            onCancel={setup ? () => setEditing(false) : undefined}
          />
        ) : (
          <p className="text-sm text-fg-hint">{t('rooms.measure.mic.none')}</p>
        ))}
      {setup?.route === 'usb-interface' && !editing && (
        <p className="text-sm text-fg" data-testid="room-mic-summary">
          {t('rooms.measure.mic.interfaceSummary', {
            mic: setup.mic.name,
            input: setup.computer.inputChannel,
            device: setup.computer.inputDevice,
          })}
        </p>
      )}
      {setup && mixer && !editing && (
        <>
          <p className="text-sm text-fg" data-testid="room-mic-summary">
            {t('rooms.measure.mic.summary', {
              mic: setup.mic.name,
              input: mixer.input,
              gain: mixer.gainDb,
            })}
            {' · '}
            {t(
              mixer.phantom
                ? 'rooms.measure.mic.phantomOn'
                : 'rooms.measure.mic.phantomOff',
            )}
          </p>
          <p className="text-sm text-fg-label" data-testid="room-mic-state">
            {mixer.configuredAt
              ? t('rooms.measure.mic.configured')
              : t('rooms.measure.mic.notConfigured', { input: mixer.input })}
          </p>
          {error && (
            <MixingNotice icon={CircleAlert} testId="room-mic-error">
              {error.message}
            </MixingNotice>
          )}
          <div className="flex flex-wrap gap-2">
            {canControl &&
              (mixer.configuredAt ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="max-md:h-11"
                  disabled={pending}
                  onClick={() => restore.mutate({ setupId: setup.id })}
                  data-testid="room-mic-restore"
                >
                  {t('rooms.measure.mic.restore')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="max-md:h-11"
                  disabled={pending}
                  onClick={() => configure.mutate({ setupId: setup.id })}
                  data-testid="room-mic-configure"
                >
                  {t('rooms.measure.mic.configure', { input: mixer.input })}
                </Button>
              ))}
            {canSetup && !mixer.configuredAt && (
              <Button
                variant="secondary"
                size="sm"
                className="max-md:h-11"
                onClick={() => setEditing(true)}
                data-testid="room-mic-edit"
              >
                {t('rooms.measure.mic.edit')}
              </Button>
            )}
          </div>
          {canControl && !mixer.configuredAt && mixer.phantom && (
            <p className="text-xs text-fg-hint">
              {t('rooms.measure.mic.phantomWarning', { input: mixer.input })}
            </p>
          )}
        </>
      )}
    </StepCard>
  )
}
