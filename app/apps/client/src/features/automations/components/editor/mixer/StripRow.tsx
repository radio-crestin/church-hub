import { useTranslation } from 'react-i18next'

import type { MixStrip, MixValue } from '~/features/mixing/types'
import { mixTargetKey } from '~/features/mixing/utils/mixValueKey'
import { stripNumberLabel } from '~/features/mixing/utils/stripNumberLabel'
import { stripTarget } from '~/features/mixing/utils/stripTarget'
import { LevelChoice } from './LevelChoice'
import { MuteChoice } from './MuteChoice'
import {
  setsRowOf,
  valueOf,
  withoutValue,
  withValue,
} from '../../../utils/values'

interface StripRowProps {
  strip: MixStrip
  values: MixValue[]
  onChange: (values: MixValue[]) => void
}

/** A channel of the mixer and what the automation does with it: its mute and its volume. */
export function StripRow({ strip, values, onChange }: StripRowProps) {
  const { t } = useTranslation('mixing')
  const target = stripTarget(strip)
  const key = mixTargetKey(target)
  const name = strip.name || stripNumberLabel(strip, t)
  const on = valueOf(values, target, 'on')
  const level = valueOf(values, target, 'level')

  const set = (param: 'on' | 'level', value: boolean | number | undefined) =>
    onChange(
      value === undefined
        ? withoutValue(values, { target, param })
        : withValue(values, { target, param, value }),
    )

  return (
    <li
      data-testid={`automation-strip-${key}`}
      className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 last:border-b-0"
    >
      <span
        className={`w-28 shrink-0 truncate text-sm max-md:basis-full max-md:pt-1 ${
          setsRowOf(values, target) ? 'font-medium text-fg' : 'text-fg-label'
        }`}
      >
        {name}
      </span>
      <MuteChoice
        value={typeof on === 'boolean' ? on : undefined}
        name={name}
        onChange={(value) => set('on', value)}
        testId={`automation-mute-${key}`}
      />
      <LevelChoice
        value={typeof level === 'number' ? level : undefined}
        now={strip.level}
        name={name}
        onChange={(value) => set('level', value)}
        testId={`automation-level-${key}`}
      />
    </li>
  )
}
