import { useTranslation } from 'react-i18next'

import type { InsertStatus } from '../types'

/** Under an insert: why the mix passes it by (too slow here, its model missing) in orange, else the latency it adds. */
export function InsertNote({ live }: { live: InsertStatus | undefined }) {
  const { t } = useTranslation('mixing')
  if (!live) return null
  if (live.bypassedBy) {
    return (
      <p
        className="px-1 text-xs text-warning"
        data-testid={`broadcast-insert-${live.id}-bypassed`}
      >
        {t(`broadcast.chain.bypassedBy.${live.bypassedBy}`)}
      </p>
    )
  }
  if (live.latencyMs <= 0) return null
  return (
    <p className="px-1 text-xs tabular-nums text-fg-hint">
      {t('broadcast.chain.latency', { ms: live.latencyMs.toFixed(1) })}
    </p>
  )
}
