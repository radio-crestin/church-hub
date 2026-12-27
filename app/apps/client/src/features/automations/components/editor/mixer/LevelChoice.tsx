import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DbInput } from '~/features/mixing/components/controls/DbInput'
import { MAX_DB } from '~/features/mixing/constants'
import { HeaderIconButton } from '~/ui/button'
import { Slider } from '~/ui/slider'

/** Below this a volume is as good as off: the slider spends its travel on what is heard. */
const QUIETEST_DB = -60

interface LevelChoiceProps {
  /** The volume in dB; undefined: left as it is. */
  value: number | undefined
  /** What the mixer has now: where a new volume starts. */
  now: number
  name: string
  onChange: (value: number | undefined) => void
  testId: string
}

/** What an automation does with a channel's volume: leaves it, or sets it. */
export function LevelChoice({
  value,
  now,
  name,
  onChange,
  testId,
}: LevelChoiceProps) {
  const { t } = useTranslation('automations')
  if (value === undefined) {
    return (
      <button
        type="button"
        onClick={() => onChange(Math.round(now * 10) / 10)}
        aria-label={t('editor.do.setVolumeLabel', { name })}
        data-testid={testId}
        className="ml-auto h-7 shrink-0 rounded-md px-2 text-xs text-fg-label transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:h-10 touch:px-3"
      >
        {t('editor.do.setVolume')}
      </button>
    )
  }
  const label = t('editor.do.volumeLabel', { name })
  return (
    <div
      data-testid={testId}
      className="flex min-w-0 flex-1 basis-56 items-center gap-2"
    >
      <Slider
        value={[Math.max(QUIETEST_DB, value)]}
        min={QUIETEST_DB}
        max={MAX_DB}
        step={0.5}
        showValue={false}
        label={label}
        onValueChange={([db]) => db !== undefined && onChange(db)}
        className="min-w-0 flex-1"
      />
      <DbInput
        value={value}
        label={label}
        disabled={false}
        onCommit={onChange}
      />
      <HeaderIconButton
        label={t('editor.do.clearVolume', { name })}
        onClick={() => onChange(undefined)}
      >
        <X aria-hidden strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
    </div>
  )
}
