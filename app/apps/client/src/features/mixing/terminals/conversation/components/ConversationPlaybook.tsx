import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PlaybookChecklist } from '../../../agents/components/playbooks/PlaybookChecklist'
import { PlaybookRunStatus } from '../../../agents/components/playbooks/PlaybookRunStatus'
import { useMixingTool } from '../../../agents/hooks/useMixingTool'
import { useSundayStatus } from '../../../agents/hooks/usePlaybookStatus'
import type { PlaybookDetail } from '../../../agents/playbookTypes'
import { playbookOfSession } from '../../../agents/utils/playbookOfSession'
import { playbookStepState } from '../../../agents/utils/playbookStepState'
import { useMixingConsole } from '../../../hooks/useMixingConsole'

/** A step still to do or going now: the one to show while the checklist is folded. */
const OPEN_STATES = new Set(['current', 'todo', 'recheck'])

/**
 * The playbook a session runs, pinned over its chat: its title and how far
 * it is today, the step it is on (ticked from real state, by the agent or
 * by hand), and the whole checklist when unfolded. Nothing for a session
 * that runs none.
 */
export function ConversationPlaybook({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const sunday = useSundayStatus()
  const [open, setOpen] = useState(false)
  const playbook = playbookOfSession(
    [...(sunday.data?.others ?? []), ...(sunday.data?.playbooks ?? [])],
    sessionId,
  )
  const detail = useMixingTool<PlaybookDetail>(
    'playbooks',
    'get_playbook',
    { id: playbook?.id },
    Boolean(playbook),
  )
  if (!playbook || !detail.data) return null

  const steps = detail.data.steps
  const now = steps.find((step) =>
    OPEN_STATES.has(
      playbookStepState(
        step.number,
        playbook.steps.find((s) => s.number === step.number),
        playbook.run,
      ),
    ),
  )
  const shown = open ? steps : now ? [now] : []
  return (
    <section
      aria-label={playbook.title}
      data-testid="mixing-conversation-playbook"
      data-playbook={playbook.id}
      data-open={open}
      className="flex max-h-[50%] shrink-0 flex-col gap-1 overflow-y-auto border-b border-line px-3 py-2 scrollbar-thin @2xl:px-5"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        data-testid="mixing-conversation-playbook-toggle"
        className="-mx-1 flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-left hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
      >
        <ChevronRight
          aria-hidden="true"
          strokeWidth={1.5}
          className={`h-4 w-4 shrink-0 text-fg-label ${open ? 'rotate-90' : ''}`}
        />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
          {playbook.title}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-fg-hint">
          {t('agents.playbooks.sunday.count', {
            done: playbook.doneCount,
            total: playbook.steps.length,
          })}
        </span>
      </button>
      <p className="text-xs text-fg-hint">
        <PlaybookRunStatus run={playbook.run ?? undefined} />
      </p>
      {shown.length > 0 && (
        <PlaybookChecklist
          playbookId={playbook.id}
          steps={shown}
          status={playbook}
          canMark={canControl}
          compact
        />
      )}
    </section>
  )
}
