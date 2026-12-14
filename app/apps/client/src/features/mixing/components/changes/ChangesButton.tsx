import { Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixLocks } from '../../hooks/useMixLocks'

interface ChangesButtonProps {
  isOpen: boolean
  onToggle: () => void
}

/** Opens and closes the Changes drawer; says how many parameters the operator holds. */
export function ChangesButton({ isOpen, onToggle }: ChangesButtonProps) {
  const { t } = useTranslation('mixing')
  const held = useMixLocks(true).data?.length ?? 0

  return (
    <button
      type="button"
      aria-pressed={isOpen}
      aria-controls="mixing-changes"
      onClick={onToggle}
      data-testid="mixing-changes-toggle"
      className={`inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus pointer-coarse:h-11 ${
        isOpen
          ? 'bg-selected text-fg'
          : 'bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover'
      }`}
    >
      <Undo2 strokeWidth={1.5} className="h-4 w-4" />
      {t('changes.title')}
      {held > 0 && (
        <span
          className="rounded-md bg-field px-1.5 text-xs tabular-nums text-fg-label"
          title={t('changes.locks.title', { count: held })}
        >
          {t('changes.heldCount', { count: held })}
        </span>
      )}
    </button>
  )
}
