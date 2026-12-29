import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { NewTerminalChoice } from './NewTerminalChoice'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useTerminalAgents } from '../hooks/useTerminalAgents'
import { TERMINAL_AGENTS, type TerminalAgent } from '../types'

interface NewTerminalDialogProps {
  onChoose: (agent: TerminalAgent) => void
  onClose: () => void
}

/**
 * What + opens: which kind of terminal to start. One that isn't installed on
 * this computer shows how to install it; it is looked for again each time
 * the window opens.
 */
export function NewTerminalDialog({
  onChoose,
  onClose,
}: NewTerminalDialogProps) {
  const { t } = useTranslation('mixing')
  const agents = useTerminalAgents(true)
  const { refetch } = agents
  useEffect(() => {
    void refetch()
  }, [refetch])
  return (
    <HostFxDialog
      title={t('terminals.new.title')}
      onClose={onClose}
      testId="mixing-terminal-new-dialog"
    >
      <ul className="flex flex-col gap-2">
        {TERMINAL_AGENTS.map((agent) => (
          <NewTerminalChoice
            key={agent}
            agent={agent}
            missing={
              agents.data?.find((entry) => entry.agent === agent)?.available ===
              false
            }
            onChoose={() => onChoose(agent)}
          />
        ))}
      </ul>
      <Link
        to="/settings/mixing/agents"
        data-testid="mixing-terminals-external"
        className="mt-3 flex h-8 w-fit items-center gap-1.5 rounded-md text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
      >
        {t('terminals.external')}
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
      </Link>
    </HostFxDialog>
  )
}
