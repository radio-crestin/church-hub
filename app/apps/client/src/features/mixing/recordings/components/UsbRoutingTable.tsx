import { useTranslation } from 'react-i18next'

import { planText } from '../../utils/planText'
import type { BeforeAfterRow, RecordingProposal } from '../types'

interface UsbRoutingTableProps {
  rows: BeforeAfterRow[]
  proposals: RecordingProposal[]
  approved: ReadonlySet<string>
  onToggle: (ids: string[], on: boolean) => void
}

/**
 * X Air: each USB channel the computer records, what it carries now and
 * after, and its track. A row a suggestion changes has a checkbox; its why
 * is under it.
 */
export function UsbRoutingTable({
  rows,
  proposals,
  approved,
  onToggle,
}: UsbRoutingTableProps) {
  const { t } = useTranslation('mixing')
  const byId = new Map(proposals.map((p) => [p.id, p]))
  return (
    <ul
      data-testid="mixing-recordings-routing-table"
      className="flex flex-col divide-y divide-line rounded-lg border border-line"
    >
      {rows.map((row) => {
        const on = row.changes.some((id) => approved.has(id))
        const why = row.changes
          .flatMap((id) => {
            const proposal = byId.get(id)
            const said = proposal?.askAgain ?? proposal?.why
            return said ? [planText(said, t)] : []
          })
          .join(' ')
        const changes = row.changes.length > 0
        return (
          <li key={row.usb}>
            <label
              className={`flex min-h-11 items-start gap-3 px-3 py-2 text-sm ${changes ? 'cursor-pointer' : ''}`}
            >
              <input
                type="checkbox"
                aria-label={t('recordings.routing.change', { usb: row.usb })}
                disabled={!changes}
                checked={on}
                onChange={(e) => onToggle(row.changes, e.target.checked)}
                className={`mt-0.5 h-4 w-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus ${changes ? '' : 'invisible'}`}
              />
              <span className="w-14 shrink-0 text-fg-hint tabular-nums">
                {t('recordings.routing.usb', { usb: row.usb })}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-fg-body">
                  {changes && on ? (
                    <>
                      <span className="text-fg-hint line-through">
                        {row.now}
                      </span>
                      {' → '}
                      {row.after}
                    </>
                  ) : (
                    row.now
                  )}
                </span>
                {why && <span className="text-xs text-fg-hint">{why}</span>}
              </span>
              <span className="w-32 shrink-0 truncate text-right text-fg max-sm:w-20">
                {row.track ?? t('recordings.routing.notRecorded')}
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}
