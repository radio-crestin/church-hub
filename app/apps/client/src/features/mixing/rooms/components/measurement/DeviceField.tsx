import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import type { InputDevice } from '../../hooks/useInputDevices'
import { CommitField } from '../fields/CommitField'

interface DeviceFieldProps {
  /** The computer's recording devices; undefined when they can't be listed (typed by name then). */
  devices: InputDevice[] | undefined
  value: string
  onChange: (name: string) => void
}

/** The computer's sound card that records the console's USB audio. */
export function DeviceField({ devices, value, onChange }: DeviceFieldProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  if (!devices?.length) {
    return (
      <CommitField
        label={t('rooms.measure.mic.device')}
        value={value}
        onCommit={onChange}
        disabled={false}
        testId="room-mic-device"
      />
    )
  }
  const names = devices.map((d) => d.name)
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t('rooms.measure.mic.device')}</Label>
      <NativeSelect
        id={id}
        value={value}
        options={[
          ...(names.includes(value) ? [] : [{ value, label: value }]),
          ...names.map((name) => ({ value: name, label: name })),
        ]}
        onChange={onChange}
        testId="room-mic-device"
      />
    </div>
  )
}
