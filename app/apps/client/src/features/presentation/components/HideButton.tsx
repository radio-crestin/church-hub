import { EyeOff, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { KeyboardShortcutBadge } from '~/ui/kbd'

interface HideButtonProps {
  onHide: () => void
  isHiding: boolean
  /** Escape does something else for now. */
  isEscapeTaken?: boolean
}

/** Takes what is on the screens off them, as Escape does. */
export function HideButton({
  onHide,
  isHiding,
  isEscapeTaken = false,
}: HideButtonProps) {
  const { t } = useTranslation('presentation')
  return (
    <button
      type="button"
      onClick={onHide}
      disabled={isHiding}
      className="flex shrink-0 items-center gap-1.5 h-8 px-3 text-sm font-medium text-fg bg-raised shadow-[inset_0_0_0_1px_var(--color-line)] rounded-lg hover:bg-hover disabled:opacity-50 transition-colors"
      data-tooltip={isEscapeTaken ? undefined : `${t('controls.hide')} (Esc)`}
    >
      {isHiding ? (
        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <EyeOff size={16} strokeWidth={1.5} />
      )}
      <span>{t('controls.hide')}</span>
      {!isEscapeTaken && <KeyboardShortcutBadge shortcut="Escape" />}
    </button>
  )
}
