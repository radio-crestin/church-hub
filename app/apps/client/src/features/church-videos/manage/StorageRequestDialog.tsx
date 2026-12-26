import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { useChurchVideoActions } from '../hooks/useChurchVideos'
import { videoErrorText } from '../utils/videoErrorText'

/** Asks Church Hub for storage: how to reach the church, and what it needs. */
export function StorageRequestDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('videos')
  const dialog = useRef<HTMLDialogElement>(null)
  const { requestStorage } = useChurchVideoActions()
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => dialog.current?.showModal(), [])

  const send = (event: FormEvent) => {
    event.preventDefault()
    requestStorage.mutate(
      { contact: contact.trim(), note: note.trim() },
      { onSuccess: () => dialog.current?.close() },
    )
  }

  return (
    <dialog
      ref={dialog}
      data-testid="storage-request-dialog"
      aria-labelledby="storage-request-title"
      className="fixed inset-0 m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50"
      onClose={onClose}
    >
      <form onSubmit={send} className="space-y-4 p-5">
        <div>
          <h2
            id="storage-request-title"
            className="text-base font-semibold text-fg"
          >
            {t('storageRequest.title')}
          </h2>
          <p className="mt-1 text-sm text-fg-label">
            {t('storageRequest.hint')}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="storage-request-contact">
            {t('storageRequest.contact')}
          </Label>
          <Input
            id="storage-request-contact"
            value={contact}
            required
            pattern=".*\S.*"
            maxLength={200}
            autoComplete="email"
            onChange={(event) => setContact(event.target.value)}
            data-testid="storage-request-contact"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="storage-request-note">
            {t('storageRequest.note')}
          </Label>
          <textarea
            id="storage-request-note"
            value={note}
            rows={3}
            maxLength={1000}
            placeholder={t('storageRequest.notePlaceholder')}
            onChange={(event) => setNote(event.target.value)}
            data-testid="storage-request-note"
            className="block w-full resize-none rounded-[10px] bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus md:text-sm"
          />
        </div>
        {requestStorage.error && (
          <p role="alert" className="text-sm text-danger">
            {t('storageRequest.failed', {
              error: videoErrorText(requestStorage.error, t),
            })}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => dialog.current?.close()}
          >
            {t('cancel')}
          </Button>
          <Button
            type="submit"
            disabled={requestStorage.isPending}
            data-testid="storage-request-send"
          >
            {t(
              requestStorage.isPending
                ? 'storageRequest.sending'
                : 'storageRequest.send',
            )}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
