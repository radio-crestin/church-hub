import { Check, Copy, Loader2, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useHasPermission } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { useEditMessage } from './EditMessageContext'
import { MessageText } from './MessageText'
import { useBroadcastMessage } from '../../hooks'

interface ShareMessageProps {
  url: string | null
  /** With no link yet: what its place says, and whether one is on its way. */
  noLink: { words: string; isComing: boolean }
  /** The words that say something about the link. */
  describedBy?: string
}

/**
 * The message that shares the livestream, whole, as the church wrote it: it is
 * copied, never sent. Who may change the settings edits its text here.
 */
export function ShareMessage({ url, noLink, describedBy }: ShareMessageProps) {
  const { t } = useTranslation('livestream')
  const canEdit = useHasPermission('settings.edit')
  const pieces = useBroadcastMessage(url)
  const [copied, setCopied] = useState(false)
  const editMessage = useEditMessage()
  const Icon = copied ? Check : Copy

  const copy = async () => {
    await navigator.clipboard.writeText(pieces.join(url ?? ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex h-full flex-col gap-2 @md:flex-row @md:gap-3">
      <div
        // Scrolled with the keyboard too, when the message is long.
        tabIndex={0}
        role="region"
        aria-label={t('message.label')}
        className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-field px-3 py-2 text-sm text-fg-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <p
          data-testid="share-message"
          className="select-text whitespace-pre-wrap [overflow-wrap:anywhere]"
        >
          <MessageText
            pieces={pieces}
            link={
              url ?? (
                <span
                  data-testid={noLink.isComing ? 'link-loading' : 'link-none'}
                  className="text-fg-label"
                >
                  {noLink.isComing && (
                    <Loader2
                      className="mr-1.5 inline size-4 animate-spin align-text-bottom motion-reduce:animate-none"
                      aria-hidden
                    />
                  )}
                  {noLink.words}
                </span>
              )
            }
          />
        </p>
      </div>
      <div className="flex shrink-0 gap-1.5 whitespace-nowrap @md:w-44 @md:flex-col">
        <Button
          type="button"
          size="sm"
          disabled={!url}
          onClick={copy}
          aria-describedby={describedBy}
          data-testid="share-message-copy"
          className="@max-md:flex-1"
        >
          <Icon size={16} strokeWidth={1.5} aria-hidden />
          <span aria-live="polite">
            {copied ? t('broadcast.copied') : t('broadcast.copyToClipboard')}
          </span>
        </Button>
        {canEdit && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t('message.edit')}
            onClick={editMessage}
            data-testid="share-message-edit"
          >
            <Pencil size={16} strokeWidth={1.5} aria-hidden />
            <span className="@max-md:hidden">{t('message.edit')}</span>
          </Button>
        )}
      </div>
    </div>
  )
}
