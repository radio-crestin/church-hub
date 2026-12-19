import { useTranslation } from 'react-i18next'

import type { PlaybookStatus } from '../../playbookTypes'

interface SundayPlaybookRowProps {
  /** Its place in the Sunday's order; none for another playbook running now. */
  number?: number
  playbook: PlaybookStatus
  selected: boolean
  onSelect: () => void
}

/** One playbook of the Sunday: its place in the order, its title, and how many of its steps are done today. */
export function SundayPlaybookRow({
  number,
  playbook,
  selected,
  onSelect,
}: SundayPlaybookRowProps) {
  const { t } = useTranslation('mixing')
  const total = playbook.steps.length
  const share = total ? Math.round((playbook.doneCount / total) * 100) : 0
  return (
    <li>
      <button
        type="button"
        data-testid={`mixing-sunday-${playbook.id}`}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        className={`flex min-h-9 w-full items-center gap-3 rounded-lg px-2 text-left text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11 ${
          selected
            ? 'bg-selected font-medium text-fg'
            : 'text-fg-body hover:bg-hover'
        }`}
      >
        <span className="w-4 shrink-0 text-xs tabular-nums text-fg-hint">
          {number}
        </span>
        <span className="min-w-0 flex-1 truncate">{playbook.title}</span>
        <span
          role="progressbar"
          aria-label={playbook.title}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={playbook.doneCount}
          className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-field"
        >
          <span
            className="block h-full rounded-full bg-fg"
            style={{ width: `${share}%` }}
          />
        </span>
        <span
          data-testid="mixing-sunday-count"
          className="w-10 shrink-0 text-right text-xs tabular-nums font-normal text-fg-label"
        >
          {t('agents.playbooks.sunday.count', {
            done: playbook.doneCount,
            total,
          })}
        </span>
      </button>
    </li>
  )
}
