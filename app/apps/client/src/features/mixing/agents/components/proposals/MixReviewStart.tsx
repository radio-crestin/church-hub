import { useNavigate } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { createLogger } from '~/utils/logger'
import { MixingNotice } from '../../../components/MixingNotice'
import {
  DEFAULT_COLS,
  DEFAULT_ROWS,
  LAST_AGENT_KEY,
} from '../../../terminals/constants'
import { useStartableAgents } from '../../../terminals/hooks/useStartableAgents'
import { useTerminalActions } from '../../../terminals/hooks/useTerminalActions'
import { openTerminal } from '../../../terminals/openTerminal'
import type { TerminalAgent } from '../../../terminals/types'
import { SegmentedTabs } from '../SegmentedTabs'

const logger = createLogger('mixing:review')

/** The longest request the server takes as a conversation's first message. */
const REQUEST_MAX = 2000

/**
 * Starts a Mix review: the person says what to listen to, and Claude Code or
 * Codex runs the mix-review playbook in a conversation of its own, which
 * proposes here and can't change any mixer. Its chat opens in Agents.
 */
export function MixReviewStart() {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const fieldId = useId()
  const { canRun, available, preferred, checked } = useStartableAgents()
  const { start } = useTerminalActions()
  const [request, setRequest] = useState('')
  const [chosen, setChosen] = useState<TerminalAgent | null>(null)
  if (!canRun) return null
  const agent = chosen && available.includes(chosen) ? chosen : preferred
  if (!agent) {
    return checked ? (
      <p className="text-xs text-fg-hint">{t('agents.playbooks.noAgent')}</p>
    ) : null
  }

  const submit = async () => {
    localStorage.setItem(LAST_AGENT_KEY, agent)
    const text = request.trim()
    const terminal = await start
      .mutateAsync({
        agent,
        folder: null,
        mode: 'conversation',
        cols: DEFAULT_COLS,
        rows: DEFAULT_ROWS,
        review: true,
        ...(text && { prompt: text }),
      })
      .catch((error: Error) => {
        logger.warn('Starting a Mix review failed', error.message)
        return null
      })
    if (!terminal) return
    setRequest('')
    openTerminal(terminal.id)
    await navigate({ to: '/mixing', search: { view: 'agents' } })
  }

  return (
    <form
      className="flex flex-col gap-2 rounded-[10px] border border-line p-3"
      data-testid="mixing-review-start"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <label htmlFor={fieldId} className="text-sm font-medium text-fg">
        {t('agents.review.title')}
      </label>
      <p className="text-xs text-fg-hint">{t('agents.review.description')}</p>
      <textarea
        id={fieldId}
        value={request}
        onChange={(event) => setRequest(event.target.value)}
        maxLength={REQUEST_MAX}
        rows={2}
        placeholder={t('agents.review.placeholder')}
        data-testid="mixing-review-request"
        className="w-full resize-y rounded-[10px] border-0 bg-field p-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-sm"
      />
      {start.error && (
        <div role="alert">
          <MixingNotice icon={TriangleAlert}>
            {t('terminals.new.failed', { error: start.error.message })}
          </MixingNotice>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {available.length > 1 && (
          <SegmentedTabs
            label={t('agents.review.agent')}
            options={available}
            value={agent}
            onChange={setChosen}
            optionLabel={(option) => t(`terminals.agents.${option}`)}
            testId="mixing-review-agent"
          />
        )}
        <Button
          type="submit"
          size="sm"
          disabled={start.isPending}
          data-testid="mixing-review-run"
          className="w-fit max-md:h-11"
        >
          {t('agents.review.start', {
            agent: t(`terminals.agents.${agent}`),
          })}
        </Button>
      </div>
    </form>
  )
}
