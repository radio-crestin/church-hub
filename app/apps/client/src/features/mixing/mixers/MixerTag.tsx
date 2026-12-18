import { Cpu, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { StepMixer } from '../agents/playbookTypes'

const ICONS = { console: SlidersHorizontal, virtual: Cpu } as const

/**
 * Which mixer something acts on, as a grey tag: the console (the desk over
 * OSC) or Church Hub's virtual mixer (CH-324's words and icons). Its long
 * form is its tooltip and accessible name.
 */
export function MixerTag({ mixer }: { mixer: StepMixer }) {
  const { t } = useTranslation('mixing')
  const Icon = ICONS[mixer]
  return (
    <span
      data-testid="mixing-mixer-tag"
      data-mixer={mixer}
      title={t(`mixers.${mixer}Long`)}
      className="inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-field px-1.5 text-xs font-normal text-fg-label"
    >
      <Icon aria-hidden strokeWidth={1.5} className="h-3 w-3" />
      {t(`mixers.${mixer}`)}
    </span>
  )
}
