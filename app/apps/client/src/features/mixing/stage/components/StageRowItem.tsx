import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { RowWarning } from '../utils/rowWarnings'
import type { StageRow } from '../utils/stageRows'

interface StageRowItemProps {
  row: StageRow
  warnings: RowWarning[]
  selected: boolean
  /** The mic's model name, from the library. */
  modelOf: (profileId: string | undefined) => string | undefined
  onOpen: () => void
}

/** One console input on the stage: the channel, what is plugged in, who stands there, phantom and what to watch. */
export function StageRowItem({
  row,
  warnings,
  selected,
  modelOf,
  onOpen,
}: StageRowItemProps) {
  const { t } = useTranslation('mixing')
  const things = [
    ...row.mics.map((m) =>
      [m.model ?? modelOf(m.profileId), m.name].filter(Boolean).join(' · '),
    ),
    ...row.sources.map((s) => t('stage.di', { name: s.name })),
  ]
  const live = row.live
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-pressed={selected}
        data-testid={`mixing-stage-row-${row.key}`}
        className={`grid min-h-11 w-full grid-cols-[2.5rem_1fr] items-center gap-x-3 gap-y-0.5 rounded-lg px-2 py-2 text-left text-sm md:grid-cols-[2.5rem_7rem_1fr_9rem_3rem] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${selected ? 'bg-selected' : 'hover:bg-hover'}`}
      >
        <span className="font-mono text-xs tabular-nums text-fg-hint">
          {row.channel ?? '—'}
        </span>
        <span className="truncate text-fg md:col-auto">
          {live?.name ||
            (row.channel
              ? t('stage.channel', { n: row.channel })
              : t('stage.unplugged'))}
        </span>
        <span className="col-start-2 truncate text-fg-label md:col-start-auto">
          {things.join(', ') || t('stage.nothingPlugged')}
        </span>
        <span className="col-start-2 truncate text-fg-label md:col-start-auto">
          {row.people.join(', ') || '—'}
        </span>
        <span className="hidden text-xs text-fg-hint md:block">
          {live?.phantom === undefined
            ? ''
            : live.phantom
              ? t('stage.phantom')
              : t('stage.off')}
        </span>
        {warnings.length > 0 && (
          <span className="col-span-full col-start-2 flex flex-col gap-0.5 text-xs text-fg-label">
            {warnings.map((w) => (
              <span key={w.key} className="flex items-start gap-1.5">
                <TriangleAlert
                  aria-hidden
                  className="mt-0.5 h-3 w-3 shrink-0"
                  strokeWidth={2}
                />
                {t(`stage.warnings.${w.key}`, w.values)}
              </span>
            ))}
          </span>
        )}
      </button>
    </li>
  )
}
