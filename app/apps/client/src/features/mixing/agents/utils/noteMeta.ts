import type { TFunction } from 'i18next'

import type { SoundNote } from '../noteTypes'

/** What a note is and who wrote it: "Heard · You", "Changed · Claude Code · edited". */
export function noteMeta(note: SoundNote, t: TFunction): string {
  return [
    t(`mixing:agents.notes.kinds.${note.kind}`),
    note.author === 'user'
      ? t('mixing:agents.notes.you')
      : note.agent || t('mixing:agents.notes.anAgent'),
    note.event,
    note.editedAt !== null && t('mixing:agents.notes.edited'),
  ]
    .filter(Boolean)
    .join(' · ')
}
