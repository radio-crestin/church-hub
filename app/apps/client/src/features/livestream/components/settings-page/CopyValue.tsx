import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../../../../ui/button/Button'

interface CopyValueProps {
  /** A short name on its left; none when a field label names it. */
  label?: string
  value: string
  testId?: string
}

/** A value to type into OBS, shown with a button that copies it. */
export function CopyValue({ label, value, testId }: CopyValueProps) {
  const { t } = useTranslation('livestream')
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid={testId}>
      {label && (
        <span className="w-full text-xs text-fg-hint sm:w-20">{label}</span>
      )}
      <code className="min-w-0 flex-1 break-all rounded-lg bg-field px-3 py-1.5 font-mono text-xs text-fg">
        {value}
      </code>
      <Button
        variant="secondary"
        size="sm"
        className="max-md:h-11"
        onClick={copy}
      >
        {copied ? t('guide.copied') : t('guide.copy')}
      </Button>
    </div>
  )
}
