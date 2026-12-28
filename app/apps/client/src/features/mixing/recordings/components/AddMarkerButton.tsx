import { Flag, StickyNote } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { isTouchScreen } from '~/utils/isTouchScreen'
import type { AddMarker } from '../hooks/useAddMarker'
import type { NoteMenu } from '../hooks/useNoteMenu'

interface AddMarkerButtonProps {
  marker: AddMarker
  noteMenu: NoteMenu
  positionAt: (now: number) => number
}

/**
 * Puts a marker at the playhead. By touch, where no tooltip says that the
 * timeline can be held to add a note, it opens that menu for the playhead's
 * moment: a note or a marker.
 */
export function AddMarkerButton({
  marker,
  noteMenu,
  positionAt,
}: AddMarkerButtonProps) {
  const { t } = useTranslation('mixing')
  if (isTouchScreen()) {
    return (
      <HeaderIconButton
        label={t('recordings.notes.addEither')}
        aria-haspopup="menu"
        onClick={(event) => noteMenu.openUnder(event.currentTarget)}
        data-testid="mixing-recordings-add"
      >
        <StickyNote strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
    )
  }
  return (
    <HeaderIconButton
      label={t('changes.addMarker')}
      tooltip={t('recordings.info.marker')}
      disabled={marker.isPending}
      onClick={() => marker.add(positionAt(performance.now()))}
      data-testid="mixing-recordings-marker"
    >
      <Flag strokeWidth={1.5} className="h-4 w-4" />
    </HeaderIconButton>
  )
}
