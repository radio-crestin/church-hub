import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { Label } from '~/ui/label'
import { useMessageTemplate } from '../../hooks/useMessageTemplate'

const PLACES = ['day', 'date', 'link'] as const

/** The text of the message that shares every livestream. */
export function EditMessageDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('livestream')
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const { template, defaultTemplate, save } = useMessageTemplate()
  // Null until it is changed: what is saved shows as soon as it is read.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? template ?? ''
  const isRead = template !== undefined
  useEffect(() => dialog.current?.showModal(), [])

  const insert = (place: string) => {
    const input = field.current
    if (!input) return
    input.focus()
    input.setRangeText(
      `{${place}}`,
      input.selectionStart,
      input.selectionEnd,
      'end',
    )
    setDraft(input.value)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(text, { onSuccess: () => dialog.current?.close() })
  }

  return (
    <dialog
      ref={dialog}
      data-testid="edit-message-dialog"
      aria-labelledby="edit-message-title"
      className="fixed inset-0 m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50"
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4 p-5">
        <div>
          <h2
            id="edit-message-title"
            className="text-base font-semibold text-fg"
          >
            {t('message.title')}
          </h2>
          <p className="mt-1 text-sm text-fg-label">{t('message.hint')}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="edit-message-text">{t('message.text')}</Label>
          <textarea
            ref={field}
            id="edit-message-text"
            value={text}
            rows={6}
            maxLength={2000}
            // Not disabled: it has the focus from the start, so what is typed
            // before it is read presses no button.
            readOnly={!isRead}
            onChange={(event) => setDraft(event.target.value)}
            data-testid="edit-message-text"
            className="block w-full resize-none rounded-[10px] bg-field px-3 py-2 text-base text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus md:text-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            {PLACES.map((place) => (
              <Button
                key={place}
                type="button"
                size="sm"
                variant="secondary"
                disabled={!isRead}
                onClick={() => insert(place)}
                data-testid={`edit-message-${place}`}
              >
                {t(`message.places.${place}`)}
              </Button>
            ))}
          </div>
        </div>
        {save.error && (
          <p role="alert" className="text-sm text-danger">
            {t('message.saveFailed', { error: save.error.message })}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={!defaultTemplate || text === defaultTemplate}
            onClick={() => setDraft(defaultTemplate ?? null)}
            data-testid="edit-message-default"
          >
            {t('message.useDefault')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => dialog.current?.close()}
          >
            {t('message.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={save.isPending || !isRead}
            data-testid="edit-message-save"
          >
            {t('message.save')}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
