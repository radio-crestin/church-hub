import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { useRoomOutputs } from '../../hooks/useRoomOutputs'
import type { MixerOutputRef } from '../../types'
import { outputLabel } from '../../utils/outputLabel'

interface OutputSelectProps {
  roomId: string
  value: MixerOutputRef | undefined
  onChange: (output: MixerOutputRef) => void
  disabled: boolean
  testId: string
}

const keyOf = (ref: MixerOutputRef) =>
  [
    ref.kind,
    ref.number ?? '',
    ref.physical?.port ?? '',
    ref.physical?.number ?? '',
  ].join(':')

/** The mix (and socket) that feeds a speaker, picked from the console's outputs. */
export function OutputSelect({
  roomId,
  value,
  onChange,
  disabled,
  testId,
}: OutputSelectProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const outputs = useRoomOutputs(roomId, !disabled)
  const options = (outputs?.outputs ?? []).map((option) => ({
    value: keyOf(option.ref),
    label: outputLabel(t, option.ref),
    ref: option.ref,
  }))
  const current = value ? keyOf(value) : ''
  if (value && !options.some((option) => option.value === current)) {
    options.unshift({
      value: current,
      label: outputLabel(t, value),
      ref: value,
    })
  }

  if (disabled) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg-label">
          {t('rooms.speaker.fedBy')}
        </p>
        <p className="text-sm text-fg" data-testid={testId}>
          {value ? outputLabel(t, value) : t('rooms.speaker.noOutput')}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t('rooms.speaker.fedBy')}</Label>
      <NativeSelect
        id={id}
        value={current}
        options={[
          ...(value ? [] : [{ value: '', label: t('rooms.speaker.noOutput') }]),
          ...options,
        ]}
        onChange={(key) => {
          const picked = options.find((option) => option.value === key)
          if (picked) onChange(picked.ref)
        }}
        testId={testId}
      />
      {outputs && !outputs.live && (
        <p className="text-xs text-fg-hint">
          {t('rooms.speaker.outputsOffline')}
        </p>
      )}
    </div>
  )
}
