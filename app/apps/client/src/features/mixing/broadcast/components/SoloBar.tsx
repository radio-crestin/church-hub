import { Headphones } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastStatus } from '../types'

type SoloInput = { clear?: boolean; mode?: 'pfl' | 'afl'; on?: boolean }

/** While anything is soloed: what the headphones hear (never the stream), before or after the fader, and Clear. */
export function SoloBar({ solo }: { solo: BroadcastStatus['solo'] }) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const set = useBroadcastAction<SoloInput>('broadcast_solo')
  if (!solo || solo.strips.length === 0) return null
  const other = solo.mode === 'pfl' ? 'afl' : 'pfl'
  return (
    <section
      aria-label={t('broadcast.solo.title')}
      data-testid="broadcast-solo"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-panel px-4 py-2 text-sm"
    >
      <Headphones
        size={16}
        strokeWidth={1.5}
        aria-hidden="true"
        className="text-fg-label"
      />
      <span className="min-w-0 flex-1 text-fg">
        {t('broadcast.solo.hearing', { strips: solo.strips.join(', ') })}
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={!canControl}
        onClick={() => set.run({ mode: other })}
        data-testid="broadcast-solo-mode"
      >
        {t(`broadcast.solo.${solo.mode}`)}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={!canControl}
        onClick={() => set.run({ clear: true })}
        data-testid="broadcast-solo-clear"
      >
        {t('broadcast.solo.clear')}
      </Button>
    </section>
  )
}
