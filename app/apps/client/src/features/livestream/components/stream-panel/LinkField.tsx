import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LINK_FIELD } from './linkFieldClass'
import { CheckIcon, CopyIcon } from '../youtube-video/videoIcons'

interface LinkFieldProps {
  url: string
  /** Puts it, or the message that shares it, on the clipboard. */
  onCopy: () => Promise<void>
  copyLabel: string
  tooltip?: string
  /** The words that say something about it. */
  describedBy?: string
  testId: string
}

/** A link to give away: a press copies it. */
export function LinkField({
  url,
  onCopy,
  copyLabel,
  tooltip,
  describedBy,
  testId,
}: LinkFieldProps) {
  const { t } = useTranslation('livestream')
  const [copied, setCopied] = useState(false)
  const Icon = copied ? CheckIcon : CopyIcon
  const [, scheme = '', address = url] = url.match(/^(https?:\/\/)(.*)$/) ?? []

  const copy = async () => {
    await onCopy()
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      type="button"
      data-testid={`${testId}-copy`}
      data-link
      aria-describedby={describedBy}
      data-tooltip-side="top"
      data-tooltip={copied ? t('broadcast.copied') : (tooltip ?? copyLabel)}
      onClick={copy}
      className={`${LINK_FIELD} cursor-pointer text-left text-fg-body transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
    >
      <span data-testid={testId} className="min-w-0 flex-1 truncate">
        <span className="sr-only">{scheme}</span>
        {address}
      </span>
      <span aria-live="polite" className="sr-only">
        {copied ? t('broadcast.copied') : copyLabel}
      </span>
      <Icon
        className={`size-4 shrink-0 ${copied ? 'text-ok' : 'text-fg-label'}`}
      />
    </button>
  )
}
