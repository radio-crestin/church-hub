import { AlertCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { TextProblem } from '../types'

interface TextProblemsProps {
  problems: TextProblem[]
  onMakeBlank: (lineNumber: number) => void
}

/**
 * The lines that couldn't be saved as they are written: nothing was saved, and
 * each can be corrected in the text or kept as a blank screen.
 */
export function TextProblems({ problems, onMakeBlank }: TextProblemsProps) {
  const { t } = useTranslation('schedules')
  const ref = useRef<HTMLDivElement>(null)

  // Under a long text it would be out of sight.
  useEffect(() => {
    if (problems.length > 0) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [problems])

  if (problems.length === 0) return null

  return (
    <div
      ref={ref}
      role="alert"
      data-testid="edit-as-text-problems"
      className="space-y-2 rounded-lg border border-warning/40 bg-warning-tint p-3"
    >
      <div className="flex items-center gap-2 font-medium text-warning">
        <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
        <span>{t('editAsText.validationErrors')}</span>
      </div>
      <ul className="space-y-2 text-sm text-fg-body">
        {problems.map(({ lineNumber, content, error }) => (
          <li
            key={`${lineNumber}-${content}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-2"
          >
            <span className="min-w-40 flex-1 break-words">
              {t('editAsText.lineError', {
                line: lineNumber,
                message: t(`editAsText.errors.${error}`),
              })}{' '}
              <span className="font-mono text-fg">
                {t('editAsText.quotedLine', { text: content })}
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onMakeBlank(lineNumber)}
            >
              {t('editAsText.makeBlank')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
