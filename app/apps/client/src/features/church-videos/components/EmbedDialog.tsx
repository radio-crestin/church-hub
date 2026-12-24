import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { CopyButton } from './CopyButton'
import { embedCode } from '../utils/embedCode'

interface EmbedDialogProps {
  title: string
  embedUrl: string
  onClose: () => void
}

/** The code that shows the video in any website, ready to copy. */
export function EmbedDialog({ title, embedUrl, onClose }: EmbedDialogProps) {
  const { t } = useTranslation('videos')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const code = embedCode(embedUrl, title)

  return (
    <dialog
      ref={dialog}
      data-testid="embed-dialog"
      aria-labelledby="embed-dialog-title"
      className="fixed inset-0 m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-0 text-left shadow-popover backdrop:bg-black/50"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close()
      }}
    >
      <div className="p-5">
        <h2 id="embed-dialog-title" className="text-base font-semibold text-fg">
          {t('embed.title')}
        </h2>
        <p className="mt-1 text-sm text-fg-label">{t('embed.hint')}</p>
        <textarea
          readOnly
          value={code}
          rows={5}
          aria-label={t('embed.code')}
          data-testid="embed-code"
          onFocus={(event) => event.currentTarget.select()}
          className="mt-4 block w-full resize-none break-all rounded-lg bg-field px-3 py-2 font-mono text-xs text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => dialog.current?.close()}
          >
            {t('close')}
          </Button>
          <CopyButton value={code} testId="embed-copy">
            {t('embed.copy')}
          </CopyButton>
        </div>
      </div>
    </dialog>
  )
}
