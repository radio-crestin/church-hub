import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:agents')

/** How long "Copied" shows. */
const COPIED_MS = 2000

interface CopyButtonProps {
  text: string
  testId?: string
}

/** Copies a snippet; says "Copied" for a moment. */
export function CopyButton({ text, testId }: CopyButtonProps) {
  const { t } = useTranslation('mixing')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch (error) {
      logger.warn('Snippet not copied', error)
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={copy}
      data-testid={testId}
      className="max-md:h-11"
    >
      {copied ? (
        <Check aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
      ) : (
        <Copy aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
      )}
      {copied ? t('agents.connect.copied') : t('agents.connect.copy')}
    </Button>
  )
}
