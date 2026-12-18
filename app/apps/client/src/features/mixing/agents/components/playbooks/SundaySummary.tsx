import { useTranslation } from 'react-i18next'

import { useSundayStatus } from '../../hooks/usePlaybookStatus'
import { firstPlaybookToShow } from '../../utils/firstPlaybookToShow'

/** The Sunday section's line while it is collapsed: the playbook to go on with and how far it is today. */
export function SundaySummary() {
  const { t } = useTranslation('mixing')
  const sunday = useSundayStatus()
  const all = [
    ...(sunday.data?.others ?? []),
    ...(sunday.data?.playbooks ?? []),
  ]
  const playbook = all.find((p) => p.id === firstPlaybookToShow(all))
  if (!playbook) return null
  return (
    <span data-testid="mixing-sunday-summary">
      {playbook.title} ·{' '}
      <span className="tabular-nums">
        {t('agents.playbooks.sunday.count', {
          done: playbook.doneCount,
          total: playbook.steps.length,
        })}
      </span>
    </span>
  )
}
