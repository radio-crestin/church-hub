import { Check, Copy } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'

const logger = createLogger('church-videos')
const SAID_FOR_MS = 2_000

interface CopyButtonProps {
  value: string
  variant?: 'primary' | 'secondary' | 'raised'
  children: ReactNode
  testId?: string
}

/** Copies a value and says so on itself. */
export function CopyButton({
  value,
  variant = 'primary',
  children,
  testId,
}: CopyButtonProps) {
  const { t } = useTranslation('videos')
  const [outcome, setOutcome] = useState<'copied' | 'failed' | null>(null)
  useEffect(() => {
    if (!outcome) return
    const timer = setTimeout(() => setOutcome(null), SAID_FOR_MS)
    return () => clearTimeout(timer)
  }, [outcome])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setOutcome('copied')
    } catch (error) {
      logger.warn('Not copied', error)
      setOutcome('failed')
    }
  }
  const Icon = outcome === 'copied' ? Check : Copy

  return (
    <Button
      type="button"
      size="sm"
      variant={variant}
      onClick={copy}
      data-testid={testId}
    >
      <Icon size={16} strokeWidth={1.5} aria-hidden />
      <span aria-live="polite">
        {outcome ? t(`copy.${outcome}`) : children}
      </span>
    </Button>
  )
}
