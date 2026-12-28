import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { YouTubeSectionState } from './useYouTubeSection'
import { YouTubeLinkRow } from './YouTubeLinkRow'

/** Where the link will be: it is waited for, unless none can come. */
export function YouTubeLinkPlaceholder({
  state,
}: {
  state: YouTubeSectionState
}) {
  const { t } = useTranslation('livestream')
  const isComing = state !== 'not-connected' && state !== 'web-only'
  const words = !isComing
    ? 'broadcast.noLink'
    : state === 'waiting' || state === 'loading'
      ? 'broadcast.linkComing'
      : 'broadcast.linkAfterStart'

  return (
    <YouTubeLinkRow>
      <p
        data-testid={
          isComing ? 'broadcast-link-loading' : 'broadcast-link-none'
        }
        className="flex h-11 items-center gap-2 rounded-lg bg-field px-3 text-sm text-fg-label"
      >
        {isComing && (
          <Loader2
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
            aria-hidden
          />
        )}
        <span className="truncate">{t(words)}</span>
      </p>
    </YouTubeLinkRow>
  )
}
