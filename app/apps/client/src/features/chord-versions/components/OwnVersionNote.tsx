import { Guitar } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Above a song editor's chords: they are the user's own version's. */
export function OwnVersionNote({ name }: { name: string }) {
  const { t } = useTranslation('songs')
  return (
    <p
      data-testid="chord-version-editing-note"
      className="flex items-start gap-1.5 px-2 py-1.5 text-xs text-fg-hint"
    >
      <Guitar
        size={13}
        strokeWidth={1.5}
        aria-hidden
        className="mt-px shrink-0"
      />
      {t('chordVersions.editingVersion', { name })}
    </p>
  )
}
