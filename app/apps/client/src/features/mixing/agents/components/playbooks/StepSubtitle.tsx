import { useTranslation } from 'react-i18next'

import type {
  PlaybookRun,
  PlaybookStepState,
  StepStatus,
} from '../../playbookTypes'

interface StepSubtitleProps {
  state: PlaybookStepState
  status?: StepStatus
  run?: PlaybookRun
}

/** The line under a step: seen by Church Hub, who marked it and when, skipped, to check again, or the run's status. */
export function StepSubtitle({ state, status, run }: StepSubtitleProps) {
  const { t, i18n } = useTranslation('mixing')
  const line = (() => {
    if (state === 'current' && run) {
      return t(`agents.playbooks.run.status.${run.status}`)
    }
    if (state === 'verified') return t('agents.playbooks.state.verified')
    if (state === 'skipped') return t('agents.playbooks.state.skipped')
    if (state === 'recheck') return t('agents.playbooks.state.recheck')
    if (state === 'done' && status?.mark) {
      return t('agents.playbooks.state.markedBy', {
        who: status.mark.byAgent ?? t('agents.playbooks.you'),
        time: new Date(status.mark.at).toLocaleTimeString(i18n.language, {
          hour: '2-digit',
          minute: '2-digit',
        }),
      })
    }
    return null
  })()
  if (!line) return null
  return (
    <p
      data-testid="mixing-playbook-step-subtitle"
      className="text-xs text-fg-hint"
    >
      {line}
    </p>
  )
}
