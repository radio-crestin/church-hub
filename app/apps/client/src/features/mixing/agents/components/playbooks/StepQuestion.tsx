import type { ReactNode } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { WaitingQuestion } from '../../../terminals/components/WaitingQuestion'
import { TERMINAL_VIEW_PERMISSIONS } from '../../../terminals/constants'
import { useTerminals } from '../../../terminals/hooks/useTerminals'
import type { PlaybookRun } from '../../playbookTypes'

interface StepQuestionProps {
  run: PlaybookRun
  /** Shown when the question can't be (an agent outside Church Hub, or someone who may not watch sessions). */
  fallback: ReactNode
}

/** The question the run's agent waits on at this step, answered right here in the guide. */
export function StepQuestion({ run, fallback }: StepQuestionProps) {
  const { hasAnyPermission } = usePermissions()
  const list = useTerminals(
    run.sessionId !== null && hasAnyPermission(TERMINAL_VIEW_PERMISSIONS),
  )
  const terminal = list.data?.terminals.find(
    (candidate) => candidate.id === run.sessionId,
  )
  if (!terminal?.waiting?.question) return fallback
  return (
    <WaitingQuestion
      terminal={terminal}
      canInput={list.data?.canRun ?? false}
    />
  )
}
