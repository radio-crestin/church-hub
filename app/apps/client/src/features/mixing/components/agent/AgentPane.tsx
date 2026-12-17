import { useTranslation } from 'react-i18next'

import type { MixChange } from '../../types'
import { ChangeLog } from '../changes/ChangeLog'

const byAgent = (change: MixChange) => change.source === 'ai'

/** The agent's session: what it changed, each with Undo, from the same change log the Changes view shows. */
export function AgentPane() {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="text-sm text-fg-hint">{t('agent.hint')}</p>
      <ChangeLog
        only={byAgent}
        empty={t('agent.empty')}
        testId="mixing-agent-changes"
      />
    </div>
  )
}
