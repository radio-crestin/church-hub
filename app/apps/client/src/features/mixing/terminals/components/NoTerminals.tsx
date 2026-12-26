import { Plus, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'

interface NoTerminalsProps {
  /** One is opening by itself. */
  opening: boolean
  /** Asks which kind to start; left out for who may only watch. */
  onNew?: () => void
}

/** The Agents view while no terminal runs: the one opening, or a button for a new one. */
export function NoTerminals({ opening, onNew }: NoTerminalsProps) {
  const { t } = useTranslation('mixing')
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
