import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { CheckIcon, CopyIcon } from './videoIcons'
import { useBroadcastMessage } from '../../hooks'

/**
 * The message that shares the livestream, with its link: a press copies it.
 * Before viewers can watch (`isReady` false) it says so above the link.
 */
export function BroadcastLink({
  url,
  isReady,
}: {
  url: string
  isReady: boolean
}) {
  const { t } = useTranslation('livestream')
  const { message, copyMessage, copied } = useBroadcastMessage(url)
  const notReadyId = useId()

  return (
    <div className="space-y-1.5">
      {!isReady && (
        <p
          id={notReadyId}
          data-testid="broadcast-link-not-ready"
          className="text-sm text-fg-label"
        >
          {t('broadcast.linkNotReady')}
        </p>
      )}
      <button
        type="button"
        data-testid="broadcast-link"
        aria-describedby={isReady ? undefined : notReadyId}
        data-tooltip-side="top"
        data-tooltip={
          copied ? t('broadcast.copied') : t('broadcast.copyToClipboard')
        }
        className="relative w-full min-w-0 cursor-pointer whitespace-pre-wrap break-words rounded-lg bg-field px-3 py-2 pr-10 text-left text-sm text-fg-body transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        onClick={copyMessage}
      >
        {message || url}
        <span className="absolute right-2 top-1 p-1.5 text-fg-hint">
          {copied ? (
            <CheckIcon className="w-4 h-4 text-ok" />
          ) : (
            <CopyIcon className="w-4 h-4" />
          )}
        </span>
      </button>
    </div>
  )
}
