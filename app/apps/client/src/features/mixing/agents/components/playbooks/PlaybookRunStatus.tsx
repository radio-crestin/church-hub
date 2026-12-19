import { useTranslation } from 'react-i18next'

import type { PlaybookRun } from '../../playbookTypes'

/** Who runs the playbook, at which step and how it stands; a hint when nobody does. */
export function PlaybookRunStatus({ run }: { run: PlaybookRun | undefined }) {
  const { t } = useTranslation('mixing')
  if (!run) return <>{t('agents.playbooks.run.none')}</>
  return (
    <span data-testid="mixing-playbook-run" data-status={run.status}>
      {t('agents.playbooks.run.line', {
        who: run.agent ?? t('agents.playbooks.you'),
        step: run.step,
        total: run.totalSteps,
        status: t(`agents.playbooks.run.status.${run.status}`),
      })}
    </span>
  )
}
