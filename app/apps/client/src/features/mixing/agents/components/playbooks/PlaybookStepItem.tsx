import { Link } from '@tanstack/react-router'
import { ArrowUpRight, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { StepMark } from './StepMark'
import { StepQuestion } from './StepQuestion'
import { StepSubtitle } from './StepSubtitle'
import { MixerTag } from '../../../mixers/components/MixerTag'
import type {
  PlaybookRun,
  PlaybookStep,
  PlaybookStepState,
  StepStatus,
} from '../../playbookTypes'
import { stepPlaceSearch } from '../../utils/stepPlaceSearch'

interface PlaybookStepItemProps {
  step: PlaybookStep
  state: PlaybookStepState
  /** How it stands today (who marked it, its check). */
  status?: StepStatus
  /** The run, when this is its current step. */
  run?: PlaybookRun
  /** The agent pane's list: the title, and what you do only at the current step. */
  compact?: boolean
  /** Marks it done or skipped, or clears its mark; absent for someone who may only watch. */
  onMark?: (state: 'done' | 'skipped' | 'clear') => void
}

/**
 * One step: its check mark (a button that ticks it), the mixer it acts on,
 * who did it or what it waits for, where in the app it is done, and what
 * the agent does and what you do; the current one filled grey.
 */
export function PlaybookStepItem({
  step,
  state,
  status,
  run,
  compact = false,
  onMark,
}: PlaybookStepItemProps) {
  const { t } = useTranslation('mixing')
  const isWaiting = run?.status === 'waiting-for-user'
  const marked = state === 'done' || state === 'skipped'
  const open = step.opens && state !== 'verified' ? step.opens : null
  const place = open ? stepPlaceSearch(open) : null
  return (
    <li
      data-testid={`mixing-playbook-step-${step.number}`}
      data-state={state}
      aria-current={state === 'current' ? 'step' : undefined}
      className={`flex gap-3 rounded-lg px-2 ${compact ? 'py-1.5' : 'py-2.5'} ${state === 'current' ? 'bg-selected' : ''}`}
    >
      <StepMark
        number={step.number}
        state={state}
        onToggle={onMark && (() => onMark(marked ? 'clear' : 'done'))}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col">
            <p
              className={`text-sm ${state === 'skipped' ? 'text-fg-label' : 'font-medium text-fg'}`}
            >
              {step.title}
            </p>
            <StepSubtitle state={state} status={status} run={run} />
          </div>
          {step.mixer && <MixerTag kind={step.mixer} />}
        </div>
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
        {isWaiting && run && (
          <StepQuestion
            run={run}
            fallback={
              !step.user && (
                <p
                  data-testid="mixing-playbook-waiting"
                  className="text-sm text-fg"
                >
                  {t('agents.playbooks.run.askInChat')}
                </p>
              )
            }
          />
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
        {(place || (onMark && state === 'current')) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {place && open && (
              <Link
                to="/mixing"
                search={place}
                data-testid="mixing-playbook-step-open"
                className="inline-flex min-h-8 items-center gap-1 rounded-md text-sm font-medium text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
              >
                {t('agents.playbooks.open', {
                  place: place.section
                    ? t(`setup.sections.${place.section}`)
                    : t(`views.${place.view}`),
                })}
                <ArrowUpRight
                  aria-hidden
                  strokeWidth={1.5}
                  className="h-4 w-4"
                />
              </Link>
            )}
            {onMark && state === 'current' && (
              <button
                type="button"
                data-testid="mixing-playbook-step-skip"
                onClick={() => onMark('skipped')}
                className="inline-flex min-h-8 items-center rounded-md text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
              >
                {t('agents.playbooks.skip')}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}
