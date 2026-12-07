import { CircleAlert, Key } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import {
  isKeyProblem,
  problemMessageKey,
  type TranslationProblem,
} from '../utils/translationProblem'

interface TranslationProblemNoticeProps {
  id: string
  problem: TranslationProblem
  /** The engine's provider (OpenAI, Gemini), named in the messages. */
  provider: string
  mayEditSettings: boolean
  onConfigureKey: () => void
}

/**
 * Under the Start button: why the translation can't start or stopped, and,
 * when the fix is the API key, a button that opens the key field.
 */
export function TranslationProblemNotice({
  id,
  problem,
  provider,
  mayEditSettings,
  onConfigureKey,
}: TranslationProblemNoticeProps) {
  const { t } = useTranslation('liveTranslation')
  const keyProblem = isKeyProblem(problem.code)
  const Icon = keyProblem ? Key : CircleAlert

  return (
    <div
      data-testid="live-translation-problem"
      role="status"
      className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 bg-panel border border-line rounded-xl flex-shrink-0"
    >
      <div className="flex items-start gap-2.5 flex-1 min-w-0">
        <Icon
          className="w-4 h-4 mt-0.5 flex-shrink-0 text-fg-label"
          strokeWidth={1.5}
          aria-hidden
        />
        <div className="min-w-0">
          <p id={id} className="text-sm text-fg">
            {t(problemMessageKey(problem.code, mayEditSettings), {
              engine: provider,
            })}
          </p>
          {problem.code === 'unknown' && problem.detail && (
            <p className="mt-0.5 text-xs text-fg-hint break-words">
              {problem.detail}
            </p>
          )}
        </div>
      </div>
      {keyProblem && mayEditSettings && (
        <Button
          size="sm"
          // The primary action only while the missing key keeps Start disabled
          variant={problem.code === 'api_key_missing' ? 'primary' : 'secondary'}
          onClick={onConfigureKey}
          className="self-start sm:self-auto flex-shrink-0"
        >
          {t('problems.configureKey')}
        </Button>
      )}
    </div>
  )
}
