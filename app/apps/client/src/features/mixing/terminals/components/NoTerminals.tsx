import { Plus, Sparkles, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'

interface NoTerminalsProps {
  /** One is opening by itself. */
  opening: boolean
  /** No agent is installed here, and a command line would be no help: says so. */
  lacksAgent: boolean
  /** Asks which kind to start, with how to install one; left out for who may only watch. */
  onNew?: () => void
}

/** The agents' place while no terminal runs: the one opening, a button for a new one, or how to get an agent. */
export function NoTerminals({ opening, lacksAgent, onNew }: NoTerminalsProps) {
  const { t } = useTranslation('mixing')
  if (lacksAgent)
    return (
      <EmptyState
        icon={Sparkles}
        title={t('terminals.noAgent.title')}
        hint={t('terminals.noAgent.about')}
        action={
          onNew && (
            <Button size="sm" onClick={onNew} className="mt-2 max-md:h-11">
              {t('terminals.noAgent.install')}
            </Button>
          )
        }
        testId="mixing-terminals-no-agent"
      />
    )
  return (
    <EmptyState
      icon={SquareTerminal}
      title={t(opening ? 'terminals.opening' : 'terminals.empty')}
      action={
        !opening &&
        onNew && (
          <Button size="sm" onClick={onNew} className="mt-2 max-md:h-11">
            <Plus size={16} strokeWidth={1.5} aria-hidden />
            {t('terminals.new.title')}
          </Button>
        )
      }
      testId={opening ? 'mixing-terminals-opening' : 'mixing-terminals-empty'}
    />
  )
}
