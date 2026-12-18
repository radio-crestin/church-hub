import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import {
  DEFAULT_COLS,
  DEFAULT_ROWS,
  LAST_AGENT_KEY,
} from '../../../terminals/constants'
import { useTerminalActions } from '../../../terminals/hooks/useTerminalActions'
import { useTerminalAgents } from '../../../terminals/hooks/useTerminalAgents'
import { useTerminals } from '../../../terminals/hooks/useTerminals'
import { openTerminal } from '../../../terminals/openTerminal'
import type { TerminalAgent } from '../../../terminals/types'
import type { PlaybookRun } from '../../playbookTypes'

interface GuideMeButtonProps {
  /** What the new conversation says first (get_playbook's launchPrompt). */
  prompt: string
  /** The run going in it now: its chat opens instead. */
  run: PlaybookRun | null
  /** Shows the session's chat where the button is; without it, the Agents view opens on it. */
  onShow?: (sessionId: string) => void
}

const AGENTS: TerminalAgent[] = ['claude-code', 'codex']

/**
 * Guide me: a new conversation with the agent last started here (Claude
 * Code or Codex), told to run the playbook, which it has as a skill; its
 * chat shows (in the agent pane, or the Agents view). While one runs it in
 * Church Hub, its chat opens.
 */
export function GuideMeButton({ prompt, run, onShow }: GuideMeButtonProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const list = useTerminals(true)
  const canRun = list.data?.canRun ?? false
  const agents = useTerminalAgents(canRun)
  const { start } = useTerminalActions()
  const show = (id: string) => {
    if (onShow) {
      onShow(id)
      return
    }
    openTerminal(id)
    void navigate({ to: '/mixing', search: { view: 'agents' } })
  }

  const runningHere =
    run?.sessionId &&
    list.data?.terminals.some((terminal) => terminal.id === run.sessionId)
  if (run?.sessionId && runningHere) {
    const id = run.sessionId
    return (
      <Button
        size="sm"
        variant="secondary"
        className="w-fit max-md:h-11"
        data-testid="mixing-playbook-open-chat"
        onClick={() => show(id)}
      >
        {t('agents.playbooks.openChat')}
      </Button>
    )
  }
  if (!canRun) return null
  const last = localStorage.getItem(LAST_AGENT_KEY) as TerminalAgent | null
  const available = AGENTS.filter(
    (agent) => agents.data?.find((entry) => entry.agent === agent)?.available,
  )
  const agent = last && available.includes(last) ? last : available[0]
  if (!agent) {
    return agents.isSuccess ? (
      <p className="text-xs text-fg-hint">{t('agents.playbooks.noAgent')}</p>
    ) : null
  }
  return (
    <Button
      size="sm"
      className="w-fit max-md:h-11"
      data-testid="mixing-playbook-guide"
      disabled={start.isPending}
      onClick={async () => {
        const terminal = await start.mutateAsync({
          agent,
          folder: null,
          mode: 'conversation',
          cols: DEFAULT_COLS,
          rows: DEFAULT_ROWS,
          prompt,
        })
        show(terminal.id)
      }}
    >
      {t('agents.playbooks.guideWith', {
        agent: t(`terminals.agents.${agent}`),
      })}
    </Button>
  )
}
