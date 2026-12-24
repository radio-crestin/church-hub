import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import type { TemporaryContent } from '../types'
import { contentLink } from '../utils/contentLink'

interface ContentTypeButtonProps {
  temporaryContent: TemporaryContent
  /** Only the icon, its name spoken and shown as a tooltip (a phone's bar). */
  iconOnly?: boolean
  testId?: string
}

// `min-w-0` lets the button shrink inside a flex parent so the inner span's
// `truncate` actually applies an ellipsis instead of pushing the layout
// wider. Used in the song detail header where a long title used to crowd
// out the LIVE indicator next to it.
const WITH_NAME =
  'flex min-w-0 shrink items-center gap-2 h-8 rounded-lg px-3 text-sm font-medium bg-field text-fg hover:bg-hover transition-colors'

// On the filled background of the controls beside it (a phone's bar).
const ICON_ONLY =
  'flex h-14 w-12 shrink-0 items-center justify-center rounded-lg bg-field text-fg-label hover:bg-hover active:bg-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'

/** What is live, by its kind's icon and name; a tap opens where it came from. */
export function ContentTypeButton({
  temporaryContent,
  iconOnly = false,
  testId,
}: ContentTypeButtonProps) {
  const navigate = useNavigate()
  const { t } = useTranslation('gallery')
  const link = contentLink(temporaryContent, (kind) => t(`kinds.${kind}`))
  if (!link) return null
  const { Icon, label, target } = link

  return (
    <button
      type="button"
      onClick={() => navigate(target)}
      data-tooltip={label}
      aria-label={iconOnly ? label : undefined}
      data-testid={testId}
      className={iconOnly ? ICON_ONLY : WITH_NAME}
    >
      <Icon
        size={iconOnly ? 20 : 16}
        strokeWidth={1.5}
        className="shrink-0 text-fg-label"
      />
      {!iconOnly && <span className="truncate min-w-0">{label}</span>}
    </button>
  )
}
