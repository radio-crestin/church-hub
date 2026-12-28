import { useTranslation } from 'react-i18next'

import { Checkbox } from '~/ui/checkbox'
import { LevelBar } from '../../../meters/components/LevelBar'
import type { MixerInput } from '../types'
import { inputKey } from '../utils/inputKey'

interface InputChannelsProps {
  input: MixerInput
  chosen: number[]
  taken: number[]
  onChange: (chosen: number[]) => void
}

/** The console's own inputs, by their names, or a card's, by their number under the card's name; each has its bar. */
export function InputChannels({
  input,
  chosen,
  taken,
  onChange,
}: InputChannelsProps) {
  const { t } = useTranslation('mixing')
  const key = inputKey(input)
  return (
    <ul
      aria-label={input.name}
      className="grid grid-cols-1 gap-x-6 pr-3 pb-2 pl-10 sm:grid-cols-2"
    >
      {input.channels.map(({ source, name }) => {
        const isTaken = taken.includes(source)
        return (
          <li key={source} className="flex min-h-9 items-center gap-3">
            <Checkbox
              id={`virtual-input-${key}-${source}`}
              checked={isTaken || chosen.includes(source)}
              disabled={isTaken}
              label={
                input.kind === 'console'
                  ? name
                  : t('virtual.inputs.nth', { number: source })
              }
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...chosen, source]
                    : chosen.filter((other) => other !== source),
                )
              }
              className="min-h-9 min-w-0 flex-1 touch:min-h-11 dark:[&>input]:[color-scheme:dark] [&>span]:truncate"
            />
            <LevelBar
              meterId={`input:${key}:${source}`}
              className="h-1 w-10 shrink-0"
            />
          </li>
        )
      })}
    </ul>
  )
}
