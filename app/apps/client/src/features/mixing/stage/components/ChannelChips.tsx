import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { InputPicker } from './InputPicker'
import type { LiveInput } from '../types'

interface ChannelChipsProps {
  id: string
  channels: number[]
  inputs: LiveInput[]
  disabled?: boolean
  onChange: (channels: number[]) => void
}

/** The channels a source is DI'd into (a stereo keyboard takes two): one chip each, and a picker to add one. */
export function ChannelChips({
  id,
  channels,
  inputs,
  disabled,
  onChange,
}: ChannelChipsProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-col gap-2">
      {channels.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {channels.map((channel) => (
            <li
              key={channel}
              className="flex h-11 items-center gap-1 rounded-md bg-selected pl-2.5 text-sm text-fg md:h-8"
            >
              {t('stage.channel', { n: channel })}
              <button
                type="button"
                disabled={disabled}
                aria-label={t('stage.source.unplug', { n: channel })}
                onClick={() => onChange(channels.filter((c) => c !== channel))}
                className="flex h-11 w-11 items-center justify-center rounded-md text-fg-hint hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-8 md:w-8"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <InputPicker
        id={id}
        testId="mixing-stage-source-input"
        value={null}
        inputs={inputs.filter((input) => !channels.includes(input.channel))}
        disabled={disabled}
        onChange={(channel) =>
          channel !== null &&
          onChange([...channels, channel].sort((a, b) => a - b))
        }
      />
    </div>
  )
}
