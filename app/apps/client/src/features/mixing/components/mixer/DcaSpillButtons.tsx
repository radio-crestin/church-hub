import { useTranslation } from 'react-i18next'

import type { MixStrip } from '../../types'

interface DcaSpillButtonsProps {
  dcas: MixStrip[]
  /** The DCA spilled now; null: the whole desk. */
  spilled: number | null
  onSpill: (dca: number | null) => void
}

/** X AIR Edit's DCA Spill: a DCA's button shows only its strips on the desk; pressed again, the whole desk. */
export function DcaSpillButtons({
  dcas,
  spilled,
  onSpill,
}: DcaSpillButtonsProps) {
  const { t } = useTranslation('mixing')
  if (dcas.length === 0) return null
  return (
    <div
      role="group"
      aria-label={t('mixer.spill.label')}
      data-testid="mixing-dca-spill"
      className="flex items-center gap-x-2 max-md:w-full"
    >
      <span className="text-xs font-medium whitespace-nowrap text-fg-label">
        {t('mixer.spill.label')}
      </span>
      <div className="flex gap-0.5 max-md:flex-1">
        {dcas.map((dca) => {
          const on = spilled === dca.number
          const name = dca.name || t('strip.dca', { number: dca.number })
          return (
            <button
              key={dca.id}
              type="button"
              aria-pressed={on}
              aria-label={t('mixer.spill.button', { name })}
              data-tooltip={t('mixer.spill.button', { name })}
              onClick={() => onSpill(on ? null : dca.number)}
              data-testid={`mixing-dca-spill-${dca.number}`}
              className={`h-8 min-w-7 rounded-md px-1.5 text-sm font-medium tabular-nums transition-colors max-md:min-w-0 max-md:flex-1 pointer-coarse:h-11 md:pointer-coarse:min-w-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
                on
                  ? 'bg-fg text-app'
                  : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              {dca.number}
            </button>
          )
        })}
      </div>
    </div>
  )
}
