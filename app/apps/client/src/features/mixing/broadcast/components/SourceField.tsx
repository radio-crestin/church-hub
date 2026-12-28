import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select/NativeSelect'
import { useLookAgainWhen } from '../../mixers/virtual/hooks/useLookAgainWhen'
import { useMixerInputs } from '../../mixers/virtual/hooks/useMixerInputs'
import type { Strip } from '../types'
import { sourceText } from '../utils/sourceText'

type Source = Pick<Strip, 'device' | 'source'>

interface SourceFieldProps {
  channel: Strip
  channels: Strip[]
  /** No sound comes from its card now. */
  isLost: boolean
  disabled: boolean
  onChange: (source: Source) => void
}

const keyOf = ({ device, source }: Source) => `${device?.id ?? ''}\n${source}`

/** Which input a channel takes: the console's over USB or one of this computer's, whatever is plugged in now. */
export function SourceField({
  channel,
  channels,
  isLost,
  disabled,
  onChange,
}: SourceFieldProps) {
  const { t } = useTranslation('mixing')
  const { inputs, lookAgain } = useMixerInputs()
  useLookAgainWhen(isLost, lookAgain)
  const found = (inputs ?? []).flatMap(
    ({ kind, device, name, channels: own }) =>
      own.map((input) => ({
        source: { ...(device && { device }), source: input.source },
        label:
          kind === 'console'
            ? `${name}: ${input.source} · ${input.name}`
            : input.name,
      })),
  )
  const now = keyOf(channel)
  const own = sourceText(channel, channels, t)
  // An input that isn't plugged in now is still the channel's: in another socket it is listed anew, by the same name.
  const isGone = channel.device !== undefined && inputs !== undefined
  const options = found.some(({ source }) => keyOf(source) === now)
    ? found
    : [
        {
          source: channel,
          label: isGone
            ? t('broadcast.strip.notPluggedIn', { name: own })
            : own,
        },
        ...found,
      ]
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-fg-label">
        {t('broadcast.strip.sourceField')}
      </span>
      <NativeSelect
        id="broadcast-setting-source"
        value={now}
        options={options.map(({ source, label }) => ({
          value: keyOf(source),
          label,
        }))}
        disabled={disabled}
        onChange={(key) => {
          const picked = options.find(({ source }) => keyOf(source) === key)
          if (picked) onChange(picked.source)
        }}
        testId="broadcast-setting-source"
      />
    </label>
  )
}
