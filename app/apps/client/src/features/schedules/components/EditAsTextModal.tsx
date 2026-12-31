import { FileText, Loader2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button'
import { MissingSongResolver } from './MissingSongResolver'
import { TextProblems } from '../edit-as-text/components/TextProblems'
import { TextSummary } from '../edit-as-text/components/TextSummary'
import { useSaveScheduleText } from '../edit-as-text/hooks/useSaveScheduleText'
import { useTextLookalikes } from '../edit-as-text/hooks/useTextLookalikes'
import { asBlankScreenLines } from '../edit-as-text/utils/asBlankScreenLines'
import { plainScheduleText } from '../edit-as-text/utils/plainScheduleText'
import { keepsNotes } from '../notes/utils/keepsNotes'
import type { ScheduleItem } from '../types'
import { generateScheduleText, knownLines } from '../utils/generateScheduleText'
import { parseScheduleText } from '../utils/parseScheduleText'

const HELP_LINES = [
  'title',
  'song',
  'announcement',
  'bibleComment',
  'bible',
  'youthVersesComment',
  'youthVerses',
  'sceneComment',
  'scene',
  'blankComment',
  'blank',
  'noteComment',
  'note',
]

interface EditAsTextModalProps {
  isOpen: boolean
  onClose: () => void
  scheduleId: number | null
  currentItems: ScheduleItem[]
  onItemsUpdated: () => void
}

export function EditAsTextModal({
  isOpen,
  onClose,
  scheduleId,
  currentItems,
  onItemsUpdated,
}: EditAsTextModalProps) {
  const { t } = useTranslation('schedules')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const mouseDownTargetRef = useRef<EventTarget | null>(null)

  const [text, setText] = useState('')
  const [plainView, setPlainView] = useState(false)
  // The entries the text was made from. Others may change the presentation
  // while it is open: what is typed stays, and so does what they did.
  const [openedItems, setOpenedItems] = useState(currentItems)

  const codes = useMemo(
    () => ({
      song: t('editAsText.formatHelpLines.songSuffix'),
      blank: t('editAsText.formatHelpLines.blankSuffix'),
    }),
    [t],
  )
  const known = useMemo(
    () => knownLines(openedItems, codes),
    [openedItems, codes],
  )
  const items = useMemo(() => parseScheduleText(text, known), [text, known])
  const newBlanks = items.filter(
    ({ type, itemId }) => type === 'blank' && itemId === undefined,
  )
  const lookalikes = useTextLookalikes(
    newBlanks.flatMap(({ content, isCoded }) =>
      content && !isCoded ? content : [],
    ),
    codes,
  )

  const handleClose = () => {
    setText('')
    setProblems([])
    setMissingSongs([])
    onClose()
  }

  const {
    isSaving,
    problems,
    setProblems,
    missingSongs,
    setMissingSongs,
    save,
    saveWithSongs,
  } = useSaveScheduleText({
    scheduleId,
    openedItems,
    onSaved: () => {
      onItemsUpdated()
      handleClose()
    },
  })
  const isResolving = !isSaving && missingSongs.length > 0
  const isEditing = !isSaving && !isResolving
  // An older church computer would drop what it doesn't know of a saved text.
  const isTooOld = !keepsNotes(currentItems)

  useEffectOnChange(() => {
    if (!isOpen) return
    setOpenedItems(currentItems)
    setText(
      generateScheduleText(currentItems, {
        formatHelpLines: HELP_LINES.map((line) =>
          t(`editAsText.formatHelpLines.${line}`),
        ),
        codes,
      }),
    )
    setPlainView(false)
  }, [isOpen])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen) {
      dialog.showModal()
      // Focus textarea after modal opens
      setTimeout(() => textareaRef.current?.focus(), 100)
    } else {
      dialog.close()
    }
  }, [isOpen])

  /** Puts other lines in the place of these, by line number. */
  const rewriteLines = (changed: ReadonlyMap<number, string[]>) =>
    setText(
      text
        .split('\n')
        .flatMap((line, index) => changed.get(index + 1) ?? line)
        .join('\n'),
    )

  const makeBlank = (lineNumber: number) => {
    const line = items.find((item) => item.lineNumber === lineNumber)
    if (!line) return
    const blank = asBlankScreenLines(line.content, codes.blank)
    rewriteLines(new Map([[lineNumber, blank]]))
    // The lines after it moved: the others are found again at the next save.
    setProblems(
      blank.length > 1
        ? []
        : problems.filter((problem) => problem.lineNumber !== lineNumber),
    )
  }

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDialogElement>) => {
    mouseDownTargetRef.current = e.target
  }

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    // Only close if both mousedown and click happened on the backdrop
    // This prevents closing when selecting text and dragging outside the dialog
    if (
      e.target === dialogRef.current &&
      mouseDownTargetRef.current === dialogRef.current
    ) {
      handleClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 p-0 m-auto w-full max-w-2xl bg-transparent backdrop:bg-black/50"
      onClose={handleClose}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
    >
      <div className="bg-panel rounded-lg shadow-xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-fg" strokeWidth={1.5} />
            <h2 className="text-base font-semibold text-fg">
              {t('editAsText.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('editAsText.cancel')}
            className="p-1 hover:bg-hover rounded transition-colors"
          >
            <X className="w-5 h-5 text-fg-hint" strokeWidth={1.5} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isEditing && (
            <>
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm text-fg-label">
                  {t('editAsText.description')}
                </p>
                <button
                  type="button"
                  onClick={() => setPlainView((v) => !v)}
                  aria-pressed={plainView}
                  className="flex shrink-0 items-center gap-2 group"
                >
                  <span className="text-xs font-medium text-fg-hint group-hover:text-fg-body transition-colors">
                    {t('editAsText.plainView')}
                  </span>
                  <div
                    className={`relative w-9 h-5 rounded-full transition-colors ${
                      plainView ? 'bg-primary' : 'bg-line-strong'
                    }`}
                  >
                    <div
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-panel shadow-sm transition-transform ${
                        plainView ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </button>
              </div>

              {isTooOld && (
                <p role="alert" className="text-sm text-warning">
                  {t('editAsText.updateComputer')}
                </p>
              )}

              {plainView ? (
                <pre className="w-full px-3 py-2 bg-app border border-line rounded-lg text-fg font-mono text-sm whitespace-pre-wrap min-h-[22.5rem] select-text">
                  {plainScheduleText(text, items)}
                </pre>
              ) : (
                <>
                  <textarea
                    ref={textareaRef}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value)
                      // The lines may have moved: found again at the next save
                      if (problems.length > 0) setProblems([])
                    }}
                    aria-label={t('editAsText.title')}
                    placeholder={t('editAsText.formatHelp')}
                    rows={15}
                    className="w-full px-3 py-2 bg-field border border-transparent rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus resize-none font-mono text-sm"
                  />
                  <TextProblems problems={problems} onMakeBlank={makeBlank} />
                  <TextSummary
                    items={items}
                    newBlanks={newBlanks}
                    lookalikes={lookalikes}
                    onFix={(lines) =>
                      rewriteLines(
                        new Map(
                          lines.map(({ lineNumber, line }) => [
                            lineNumber,
                            [line],
                          ]),
                        ),
                      )
                    }
                  />
                </>
              )}
            </>
          )}

          {isResolving && (
            <MissingSongResolver
              missingSongs={missingSongs}
              onResolve={(chosen) => saveWithSongs(items, chosen)}
              onCancel={() => setMissingSongs([])}
            />
          )}

          {isSaving && (
            <div className="flex items-center justify-center py-8 gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-fg" />
              <span className="text-fg-label">
                {t('editAsText.processing')}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        {isEditing && !plainView && (
          <div className="flex justify-end gap-2 px-4 py-3 border-t border-line">
            <Button variant="ghost" onClick={handleClose}>
              {t('editAsText.cancel')}
            </Button>
            <Button
              onClick={() => save(items)}
              disabled={items.length === 0 || !scheduleId || isTooOld}
              data-testid="edit-as-text-save"
            >
              {t('editAsText.save')}
            </Button>
          </div>
        )}
      </div>
    </dialog>
  )
}
