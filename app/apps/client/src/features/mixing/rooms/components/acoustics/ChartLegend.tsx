import { useTranslation } from 'react-i18next'

const ITEMS = [
  { key: 'measured', line: 'border-fg border-t-[2.5px]' },
  { key: 'target', line: 'border-fg-hint border-t-2 border-dashed' },
  { key: 'correction', line: 'border-primary border-t-[2.5px]' },
  { key: 'after', line: 'border-fg-label border-t-[1.5px]' },
] as const

/** What each line on the response chart is. */
export function ChartLegend({ hasTarget }: { hasTarget: boolean }) {
  const { t } = useTranslation('mixing')
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-label">
      {ITEMS.filter((item) => hasTarget || item.key !== 'target').map(
        (item) => (
          <li key={item.key} className="flex items-center gap-1.5">
            <span aria-hidden className={`block w-5 ${item.line}`} />
            {t(`rooms.acoustics.legend.${item.key}`)}
          </li>
        ),
      )}
    </ul>
  )
}
