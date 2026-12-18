import { useTranslation } from 'react-i18next'

import { useWaitingSessions } from './useWaitingSessions'

/** For the sidebar's Mixing row: "Claude Code is asking you" while a session waits on the person, else nothing. */
export function useAgentAttention(): string | undefined {
  const { t } = useTranslation('mixing')
  const waiting = useWaitingSessions().at(-1)
  return waiting
    ? t('terminals.waiting.attention', { agent: waiting.label })
    : undefined
}
