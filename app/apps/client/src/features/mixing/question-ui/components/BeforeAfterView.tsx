import { useTranslation } from 'react-i18next'

import type { BeforeAfterUi } from '../types'

interface BeforeAfterViewProps {
  ui: BeforeAfterUi
}

/** What an agent changed, as a table: each setting before and after, the changed ones stronger. */
export function BeforeAfterView({ ui }: BeforeAfterViewProps) {
  const { t } = useTranslation('questionUi')

  return (
    <table
      data-testid="question-ui-before-after"
      className="w-full table-fixed border-collapse text-sm tabular-nums"
    >
      <thead>
        <tr className="border-b border-line text-left text-xs text-fg-hint">
          <th scope="col" className="w-2/5 py-1.5 pr-3 font-normal">
            <span className="sr-only">{t('beforeAfter.setting')}</span>
          </th>
          <th scope="col" className="py-1.5 pr-3 font-normal">
            {ui.beforeLabel ?? t('beforeAfter.before')}
          </th>
          <th scope="col" className="py-1.5 font-normal">
            {ui.afterLabel ?? t('beforeAfter.after')}
          </th>
        </tr>
      </thead>
      <tbody>
        {ui.rows.map((row, index) => {
          const changed = row.before !== row.after
          return (
            <tr
              key={`${row.name}-${index}`}
              data-changed={changed}
              className="border-b border-line align-top last:border-b-0 [overflow-wrap:anywhere]"
            >
              <th
                scope="row"
                className="py-1.5 pr-3 text-left font-normal text-fg-body"
              >
                {row.name}
              </th>
              <td className="py-1.5 pr-3 text-fg-label">{row.before}</td>
              <td
                className={`py-1.5 ${changed ? 'font-medium text-fg' : 'text-fg-label'}`}
              >
                {row.after}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
