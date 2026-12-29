import { useTranslation } from 'react-i18next'

import { KeyboardShortcutBadge } from '~/ui/kbd/KeyboardShortcutBadge'
import { isTouchScreen } from '~/utils/isTouchScreen'

/** The keys that work the add window, along its bottom; none on a phone. */
export function AddItemKeys({ opens }: { opens: boolean }) {
  const { t } = useTranslation('common')
  if (isTouchScreen()) return null
  return (
    <div className="flex shrink-0 items-center gap-4 border-t border-line px-4 py-2 text-xs text-fg-hint max-md:hidden">
      <span className="flex items-center gap-1.5">
        <KeyboardShortcutBadge shortcut="ArrowUp" />
        <KeyboardShortcutBadge shortcut="ArrowDown" />
        {t('addMenu.keyChoose')}
      </span>
      <span className="flex items-center gap-1.5">
        <KeyboardShortcutBadge shortcut="Enter" />
        {t(opens ? 'addMenu.keyOpen' : 'addMenu.button')}
      </span>
      <span className="ml-auto flex items-center gap-1.5">
        <KeyboardShortcutBadge shortcut="Escape" />
        {t('buttons.close')}
      </span>
    </div>
  )
}
