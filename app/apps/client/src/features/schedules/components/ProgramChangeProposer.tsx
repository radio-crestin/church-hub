import { useTranslation } from 'react-i18next'

import { ProposeChangeDialog } from '~/features/program-proposals/components/ProposeChangeDialog'
import { KeyLineEditDialog } from '~/features/song-key'
import { SongPickerModal } from '~/features/songs/components'
import { BiblePassagePickerModal } from './BiblePassagePickerModal'
import type { ProgramChangeDialogs } from '../hooks/useProgramChangeProposer'

/**
 * The dialogs of a proposed program change: the song or passage picker, the
 * key, and the confirmation with its note (useProgramChangeProposer).
 */
export function ProgramChangeProposer({
  dialogs,
}: {
  dialogs: ProgramChangeDialogs
}) {
  const { t } = useTranslation('schedules')
  return (
    <>
      <SongPickerModal
        isOpen={!!dialogs.songPick}
        onClose={dialogs.closeSongPick}
        onSongSelect={dialogs.onSongPicked}
      />
      <BiblePassagePickerModal
        isOpen={!!dialogs.passagePick}
        onClose={dialogs.closePassagePick}
        scheduleId={dialogs.scheduleId}
        onPick={dialogs.onPassagePicked}
      />
      <KeyLineEditDialog
        ref={dialogs.keyDialogRef}
        onSave={dialogs.onKeyChosen}
        saveLabel={t('proposals.dialog.next')}
      />
      <ProposeChangeDialog
        change={dialogs.change}
        isPending={dialogs.isSending}
        onSend={dialogs.send}
        onCancel={dialogs.cancel}
      />
    </>
  )
}
