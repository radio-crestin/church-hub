import { BookOpenCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlaybookSourceBadge } from './PlaybookSourceBadge'
import { usePlaybookRun } from '../../hooks/usePlaybookRun'
import type { PlaybookSummary } from '../../playbookTypes'

interface PlaybookRowProps {
  playbook: PlaybookSummary
  onOpen: (id: string) => void
}

/** One playbook in the list: its title and where it comes from, what it does, its steps and any run. */
export function PlaybookRow({ playbook, onOpen }: PlaybookRowProps) {
  const { t } = useTranslation('mixing')
  const run = usePlaybookRun(playbook.id)
  const meta = [
    t('agents.playbooks.steps', { count: playbook.stepCount }),
    playbook.estimatedTime,
    playbook.builtinChanged && t('agents.playbooks.builtinChanged'),
    playbook.errors.length > 0 && t('agents.playbooks.needsFixing'),
    run &&
      t('agents.playbooks.run.short', {
        step: run.step,
        total: run.totalSteps,
        status: t(`agents.playbooks.run.status.${run.status}`),
      }),
  ]
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(playbook.id)}
        data-testid={`mixing-playbook-row-${playbook.id}`}
        className="flex min-h-11 w-full items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <BookOpenCheck
          aria-hidden="true"
          strokeWidth={1.5}
          className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium text-fg">
              {playbook.title}
            </span>
            <PlaybookSourceBadge source={playbook.source} />
          </span>
          <span className="line-clamp-2 text-sm text-fg-hint">
            {playbook.description}
          </span>
          <span className="text-xs tabular-nums text-fg-hint">
            {meta.filter(Boolean).join(' · ')}
          </span>
        </span>
      </button>
    </li>
  )
}
