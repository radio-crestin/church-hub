import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { StageItemButton } from './StageItemButton'
import type { StageSelection } from '../types'
import type { RowWarning } from '../utils/rowWarnings'
import type { StageRow } from '../utils/stageRows'

interface StageRowItemProps {
  row: StageRow
  warnings: RowWarning[]
  /** What the editor has open. */
  selection: StageSelection
  /** The mic's model name, from the library. */
  modelOf: (profileId: string | undefined) => string | undefined
  onOpen: (selection: NonNullable<StageSelection>) => void
}

/**
 * One console input on the stage: the channel, each mic and source on it (each
 * opens its own editor), who stands there, phantom and what to watch. In columns
 * where its list has the room, else in lines under the channel.
 */
export function StageRowItem({
  row,
  warnings,
  selection,
  modelOf,
  onOpen,
}: StageRowItemProps) {
  const { t } = useTranslation('mixing')
  const isOpen = (kind: 'mic' | 'source', id: string) =>
    selection?.kind === kind && selection.id === id
  const items = [
    ...row.mics.map((m) => ({
      kind: 'mic' as const,
      id: m.id,
      label: [m.model ?? modelOf(m.profileId), m.name]
        .filter(Boolean)
        .join(' · '),
    })),
    ...row.sources.map((s) => ({
      kind: 'source' as const,
      id: s.id,
      label: t('stage.di', { name: s.name }),
    })),
    ...row.heard.map(({ source, mic }) => ({
      kind: 'source' as const,
      id: source.id,
      label: t('stage.via', { name: source.name, mic: mic.name }),
    })),
  ]
  const live = row.live
  return (
    <li
      data-testid={`mixing-stage-row-${row.key}`}
      className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-3 gap-y-0.5 rounded-lg px-2 py-1.5 text-sm @xl:grid-cols-[2.5rem_7rem_1fr_9rem_3rem]"
    >
      <span className="font-mono text-xs tabular-nums text-fg-hint">
        {row.channel ?? '—'}
      </span>
      <span className="truncate text-fg">
        {live?.name ||
          (row.channel
            ? t('stage.channel', { n: row.channel })
            : t('stage.unplugged'))}
      </span>
      <span className="col-[2/-1] -mx-2 flex min-w-0 flex-wrap @xl:col-auto">
        {items.length > 0 ? (
          items.map((item) => (
            <StageItemButton
              key={`${item.kind}-${item.id}`}
              label={item.label}
              selected={isOpen(item.kind, item.id)}
              onClick={() => onOpen({ kind: item.kind, id: item.id })}
              testId={`mixing-stage-item-${item.kind}-${item.id}`}
            />
          ))
        ) : (
          <StageItemButton
            label={t('stage.nothingPlugged')}
            selected={false}
            hint
            onClick={() => onOpen({ kind: 'mic', id: null })}
            testId={`mixing-stage-row-${row.key}-add`}
          />
        )}
      </span>
      <span className="col-[2/-1] truncate text-fg-label @xl:col-auto">
        {row.people.join(', ') || '—'}
      </span>
      {live?.phantom !== undefined && (
        <span className="col-start-3 row-start-1 text-xs text-fg-hint @xl:col-start-auto @xl:row-start-auto">
          {live.phantom ? (
            t('stage.phantom')
          ) : (
            <>
              <span className="@xl:hidden">{t('stage.phantomOff')}</span>
              <span className="@max-xl:hidden">{t('stage.off')}</span>
            </>
          )}
        </span>
      )}
      {warnings.length > 0 && (
        <span className="col-[2/-1] flex flex-col gap-0.5 text-xs text-fg-label">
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
    </li>
  )
}
