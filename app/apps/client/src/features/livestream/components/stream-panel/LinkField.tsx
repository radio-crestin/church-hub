import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** A link alone, with no message for it: a press copies it. */
export function LinkField({
  url,
  copyLabel,
  testId,
}: {
  url: string
  copyLabel: string
  testId: string
}) {
  const { t } = useTranslation('livestream')
  const [copied, setCopied] = useState(false)
  const Icon = copied ? Check : Copy

  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      type="button"
      data-testid={`${testId}-copy`}
      data-tooltip={copied ? t('broadcast.copied') : copyLabel}
      onClick={copy}
      className="flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-field px-2.5 text-left text-sm text-fg-body transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:h-11"
    >
      <span data-testid={testId} className="min-w-0 flex-1 truncate">
        {url}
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
