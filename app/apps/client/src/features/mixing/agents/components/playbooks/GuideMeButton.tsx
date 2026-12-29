import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingPanesHere } from '../../../hooks/useMixingPanes'
import { DEFAULT_COLS, DEFAULT_ROWS } from '../../../terminals/constants'
import { useStartableAgents } from '../../../terminals/hooks/useStartableAgents'
import { useTerminalActions } from '../../../terminals/hooks/useTerminalActions'
import { openTerminal } from '../../../terminals/openTerminal'
import type { PlaybookRun } from '../../playbookTypes'

interface GuideMeButtonProps {
  /** What the new conversation says first (get_playbook's launchPrompt). */
  prompt: string
  /** The run going in it now: its chat opens instead. */
  run: PlaybookRun | null
}

/**
 * Guide me: a new conversation with the agent last started here (Claude
 * Code or Codex), told to run the playbook, which it has as a skill; the
 * Agents view opens on it. While one runs it in Church Hub, its chat opens.
 */
export function GuideMeButton({ prompt, run }: GuideMeButtonProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { list, canRun, preferred: agent, checked } = useStartableAgents()
  const { start } = useTerminalActions()
  const panes = useMixingPanesHere()
  const showAgents = () => {
    // On a phone the guides are a sheet over the conversation.
    panes?.closeSheet()
    return navigate({ to: '/mixing', search: { view: 'agents' } })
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
        onClick={() => {
          openTerminal(id)
          void showAgents()
        }}
      >
        {t('agents.playbooks.openChat')}
      </Button>
    )
  }
  if (!canRun) return null
  if (!agent) {
    return checked ? (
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
          mode: 'conversation',
          cols: DEFAULT_COLS,
          rows: DEFAULT_ROWS,
          prompt,
        })
        openTerminal(terminal.id)
        await showAgents()
      }}
    >
      {t('agents.playbooks.guideWith', {
        agent: t(`terminals.agents.${agent}`),
      })}
    </Button>
  )
}
