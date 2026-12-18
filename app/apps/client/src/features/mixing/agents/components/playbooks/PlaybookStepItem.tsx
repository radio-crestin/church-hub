import { Check, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type {
  PlaybookRun,
  PlaybookStep,
  PlaybookStepState,
} from '../../playbookTypes'

interface PlaybookStepItemProps {
  step: PlaybookStep
  state: PlaybookStepState
  /** The run, when this is its current step. */
  run?: PlaybookRun
  /** The agent pane's list: the title, and what you do only at the current step. */
  compact?: boolean
}

/** One step: its number (a check once done), what the agent does and what you do; the current one filled grey. */
export function PlaybookStepItem({
  step,
  state,
  run,
  compact = false,
}: PlaybookStepItemProps) {
  const { t } = useTranslation('mixing')
  const isWaiting = run?.status === 'waiting-for-user'
  return (
    <li
      data-testid={`mixing-playbook-step-${step.number}`}
      data-state={state}
      aria-current={state === 'current' ? 'step' : undefined}
      className={`flex gap-3 rounded-lg px-2 ${compact ? 'py-1.5' : 'py-2.5'} ${state === 'current' ? 'bg-selected' : ''}`}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
          state === 'current'
            ? 'bg-fg text-panel'
            : state === 'done'
              ? 'bg-field text-fg'
              : 'bg-field text-fg-label'
        }`}
      >
        {state === 'done' ? (
          <Check
            aria-label={t('agents.playbooks.stepDone')}
            strokeWidth={2}
            className="h-3 w-3"
          />
        ) : (
          step.number
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-fg">
          {step.title}
          {run && (
            <span
              data-testid="mixing-playbook-step-status"
              className="text-xs font-normal text-fg-label"
            >
              {t(`agents.playbooks.run.status.${run.status}`)}
            </span>
          )}
        </p>
        {step.user && (!compact || run) && (
          <p
            data-testid={isWaiting ? 'mixing-playbook-waiting' : undefined}
            className={`flex gap-1.5 whitespace-pre-line text-sm ${isWaiting ? 'text-fg' : 'text-fg-label'}`}
          >
            <User
              aria-label={t('agents.playbooks.you')}
              strokeWidth={1.5}
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span className="min-w-0">{step.user}</span>
          </p>
        )}
        {isWaiting && !step.user && (
          <p data-testid="mixing-playbook-waiting" className="text-sm text-fg">
            {t('agents.playbooks.run.askInChat')}
          </p>
        )}
        {run?.note && (
          <p
            data-testid="mixing-playbook-step-note"
            className="text-sm text-fg-label"
          >
            {run.note}
          </p>
        )}
        {!compact && (
          <p className="whitespace-pre-line break-words text-sm text-fg-hint">
            {step.agent}
          </p>
        )}
      </div>
    </li>
  )
}
