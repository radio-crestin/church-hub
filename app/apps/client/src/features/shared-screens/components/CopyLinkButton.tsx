import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { useCopyLink } from '../hooks/useCopyLink'

/** How long the button says "Copied" before it offers to copy again. */
const COPIED_MS = 1600

const ICON_SWAP =
  'absolute inset-0 transition-[opacity,scale] duration-150 ease-out motion-reduce:transition-none'

interface CopyLinkButtonProps {
  url: string
  /** Icon only, for a row of small actions. */
  compact?: boolean
  testId: string
  className?: string
}

/**
 * Copies a link, and says so in place: the copy icon turns into a check
 * and the label into "Copied" for a moment, then both come back.
 */
export function CopyLinkButton({
  url,
  compact = false,
  testId,
  className,
}: CopyLinkButtonProps) {
  const { t } = useTranslation('settings')
  const copy = useCopyLink()
  const [copied, setCopied] = useState(false)
  const label = t(
    copied ? 'sections.screens.share.copied' : 'sections.screens.share.copy',
  )
  const iconSize = compact ? 14 : 16

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <Button
      variant={compact ? 'ghost' : 'secondary'}
      size={compact ? 'icon' : undefined}
      onClick={async () => setCopied(await copy(url))}
      aria-label={compact ? label : undefined}
      data-tooltip={label}
      data-testid={testId}
      data-copied={copied}
      className={className}
    >
      <span
        className="relative shrink-0"
        style={{ width: iconSize, height: iconSize }}
      >
        <Copy
          size={iconSize}
          strokeWidth={compact ? 1.75 : 1.5}
          className={`${ICON_SWAP} ${copied ? 'scale-50 opacity-0' : 'opacity-100'}`}
        />
        <Check
          size={iconSize}
          strokeWidth={compact ? 1.75 : 1.5}
          className={`${ICON_SWAP} ${copied ? 'opacity-100' : 'scale-50 opacity-0'}`}
        />
      </span>
      {compact ? (
        <span className="sr-only" aria-live="polite">
          {copied ? label : ''}
        </span>
      ) : (
        <span aria-live="polite">{label}</span>
      )}
    </Button>
  )
}
