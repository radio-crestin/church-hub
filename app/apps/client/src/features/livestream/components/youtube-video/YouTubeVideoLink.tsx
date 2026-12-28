import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { CheckIcon, CopyIcon } from './videoIcons'
import { YouTubeLinkRow } from './YouTubeLinkRow'
import { useBroadcastMessage } from '../../hooks'

/**
 * The livestream's link: a press copies the message that shares it, which the
 * tooltip shows. Before viewers can watch (`isReady` false) it says so.
 */
export function YouTubeVideoLink({
  url,
  isReady,
}: {
  url: string
  isReady: boolean
}) {
  const { t } = useTranslation('livestream')
  const { message, copyMessage, copied } = useBroadcastMessage(url)
  const notReadyId = useId()
  const Icon = copied ? CheckIcon : CopyIcon

  return (
    <YouTubeLinkRow
      note={
        !isReady && (
          <>
            {' · '}
            <span
              id={notReadyId}
              data-testid="broadcast-link-not-ready"
              className="font-medium text-fg"
            >
              {t('broadcast.linkNotReady')}
            </span>
          </>
        )
      }
    >
      <button
        type="button"
        data-testid="broadcast-link"
        aria-describedby={isReady ? undefined : notReadyId}
        data-tooltip-side="top"
        data-tooltip={message}
        className="@container flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg bg-field px-3 text-left text-sm text-fg-body transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        onClick={copyMessage}
      >
        <span className="min-w-0 flex-1 truncate">{url}</span>
        <span className="flex shrink-0 items-center gap-2 text-fg-label">
          <span className="sr-only @md:not-sr-only">
            {t(copied ? 'broadcast.copied' : 'broadcast.copyToClipboard')}
          </span>
          <Icon className={`size-4 ${copied ? 'text-ok' : ''}`} />
        </span>
      </button>
    </YouTubeLinkRow>
  )
}
