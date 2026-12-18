import { useTranslation } from 'react-i18next'

import { PlaybookRunStatus } from './PlaybookRunStatus'
import { PlaybookStepItem } from './PlaybookStepItem'
import { useMixingTool } from '../../hooks/useMixingTool'
import type { PlaybookDetail, PlaybookInbox } from '../../playbookTypes'
import { playbookStepState } from '../../utils/playbookStepState'

/**
 * The agent pane's view of the playbook running now: who runs it, its steps
 * with the current one filled, and what it waits for. Nothing when no
 * playbook runs; editing lives in Settings › Playbooks.
 */
export function PlaybookProgress() {
  const { t } = useTranslation('mixing')
  const inbox = useMixingTool<PlaybookInbox>('playbooks', 'app_playbook_inbox')
  const run = inbox.data?.runs.find(
    (candidate) =>
      candidate.status === 'running' || candidate.status === 'waiting-for-user',
  )
  const detail = useMixingTool<PlaybookDetail>(
    'playbooks',
    'get_playbook',
    { id: run?.playbookId },
    Boolean(run),
  )
  if (!run) return null
  return (
    <section
      aria-label={t('agents.playbooks.progress', { title: run.playbookTitle })}
      data-testid="mixing-playbook-progress"
      className="flex flex-col gap-2 border-b border-line pb-3"
    >
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-medium text-fg">{run.playbookTitle}</h3>
        <p className="text-xs text-fg-hint">
          <PlaybookRunStatus run={run} />
        </p>
      </div>
      <ol className="-mx-2 flex max-h-72 flex-col gap-0.5 overflow-y-auto scrollbar-thin">
        {(detail.data?.steps ?? []).map((step) => {
          const state = playbookStepState(step.number, run)
          return (
            <PlaybookStepItem
              key={step.number}
              step={step}
              state={state}
              run={state === 'current' ? run : undefined}
              compact
            />
          )
        })}
      </ol>
    </section>
  )
}
