import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface LastSongButtonProps {
  title: string
  onOpen: () => void
  testId: string
}

/**
 * The way back to the song shown last, where the one on the screens is named
 * while there is one: in the control room and in the headers of Songs. It
 * always names the song: short of room, the name is cut, never the words. It
 * only opens the song's page; nothing goes on the screens.
 */
export function LastSongButton({ title, onOpen, testId }: LastSongButtonProps) {
  const { t } = useTranslation('songs')
  const label = t('lastSong.open', { title })
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      data-tooltip={label}
      data-testid={testId}
      className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
    >
      <History size={16} strokeWidth={1.5} className="shrink-0 text-fg-label" />
      <span className="shrink-0">{t('lastSong.name')}</span>
      <span className="max-w-[200px] truncate text-fg-label">{title}</span>
    </button>
  )
}
