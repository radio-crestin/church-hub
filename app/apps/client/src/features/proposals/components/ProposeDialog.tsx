import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useSendProposal } from '../hooks/useSendProposal'
import { closeProposeDialog, useProposeRequest } from '../store/proposeRequest'
import { PROPOSAL_NOTE_MAX, type ProposeRequest } from '../types'
import { passageLabel } from '../utils/passageLabel'

const FIELD_CLASS =
  'w-full rounded-[10px] bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus lg:text-sm'

/**
 * The one propose dialog: what goes to the control room, a verse's end (so
 * a passage goes too), and an optional short note.
 */
export function ProposeDialog() {
  const { t } = useTranslation('proposals')
  const request = useProposeRequest()
  const { send, isPending } = useSendProposal()
  const [note, setNote] = useState('')
  const [endVerse, setEndVerse] = useState(0)

  useEffect(() => {
    setNote('')
    setEndVerse(request?.target.kind === 'bible' ? request.target.endVerse : 0)
  }, [request])

  const target = request && withEndVerse(request, endVerse)

  const handleSend = async () => {
    if (!target) return
    if (await send(target, note)) closeProposeDialog()
  }

  return (
    <ConfirmModal
      isOpen={!!request}
      title={t('dialog.title')}
      message={request ? labelOf(request, endVerse) : ''}
      confirmLabel={t('dialog.send')}
      onConfirm={handleSend}
      onCancel={closeProposeDialog}
      isLoading={isPending}
      testId="propose-dialog"
    >
      {request?.target.kind === 'bible' && request.passage && (
        <label className="flex items-center gap-3 text-sm text-fg-label">
          {t('dialog.untilVerse')}
          <select
            value={endVerse}
            onChange={(e) => setEndVerse(Number(e.target.value))}
            className={`${FIELD_CLASS} w-24 tabular-nums`}
            data-testid="propose-until-verse"
          >
            {verseChoices(
              request.target.startVerse,
              request.passage.lastVerse,
            ).map((verse) => (
              <option key={verse} value={verse}>
                {verse}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block text-sm text-fg-label">
        {t('dialog.note')}
        <input
          type="text"
          value={note}
          maxLength={PROPOSAL_NOTE_MAX}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('dialog.notePlaceholder')}
          className={`${FIELD_CLASS} mt-1.5`}
          data-testid="propose-note"
        />
      </label>
    </ConfirmModal>
  )
}

/** The passage runs up to `endVerse`; a song stays as it is. */
function withEndVerse(request: ProposeRequest, endVerse: number) {
  if (request.target.kind !== 'bible') return request.target
  return {
    ...request.target,
    endVerse: Math.max(endVerse, request.target.startVerse),
  }
}

function labelOf(request: ProposeRequest, endVerse: number): string {
  const { target } = request
  if (target.kind !== 'bible' || !request.passage) return request.label
  const { bookName } = request.passage
  return passageLabel(
    bookName,
    target.startChapter,
    target.startVerse,
    endVerse,
  )
}

/** The verses a passage may end on: from its start, at most 50. */
function verseChoices(startVerse: number, lastVerse: number): number[] {
  const last = Math.min(lastVerse, startVerse + 49)
  return Array.from({ length: last - startVerse + 1 }, (_, i) => startVerse + i)
}
