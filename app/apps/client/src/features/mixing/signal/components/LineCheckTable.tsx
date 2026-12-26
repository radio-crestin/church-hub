import { useTranslation } from 'react-i18next'

import type { MicRow } from '../types'

const db = (value: number | undefined) =>
  value === undefined ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(1)}`

/** The mics checked: level, level with the gain taken out, how far from the others of its model, and the verdict. */
export function LineCheckTable({ mics }: { mics: MicRow[] }) {
  const { t } = useTranslation('mixing')
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table
        data-testid="line-check-table"
        className="w-full min-w-[480px] text-sm"
      >
        <thead>
          <tr className="text-left text-xs text-fg-hint">
            <th className="py-1.5 pr-3 font-medium">
              {t('lineCheck.table.mic')}
            </th>
            <th className="py-1.5 pr-3 font-medium">
              {t('lineCheck.table.channel')}
            </th>
            <th className="py-1.5 pr-3 text-right font-medium">
              {t('lineCheck.table.level')}
            </th>
            <th className="py-1.5 pr-3 text-right font-medium">
              {t('lineCheck.table.withoutGain')}
            </th>
            <th className="py-1.5 pr-3 text-right font-medium">
              {t('lineCheck.table.versusModel')}
            </th>
            <th className="py-1.5 font-medium">
              {t('lineCheck.table.verdict')}
            </th>
          </tr>
        </thead>
        <tbody>
          {mics.map((mic) => (
            <tr key={mic.step} className="border-t border-line align-top">
              <td className="py-2 pr-3 text-fg">
                {mic.label}
                {mic.model && (
                  <span className="block text-xs text-fg-hint">
                    {mic.model}
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 tabular-nums text-fg-label">
                {mic.channel}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-fg-body">
                {db(mic.activeDbfs)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-fg-body">
                {db(mic.normalisedDbfs)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-fg-body">
                {db(mic.deviationDb)}
              </td>
              <td className="py-2 text-fg-body" data-tooltip={mic.outlier}>
                {t(`lineCheck.verdicts.${mic.verdict}`)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
