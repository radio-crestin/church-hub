/**
 * Where a step is done (`**Opens:**`): a Mixing view, or a page of
 * Settings › Mixing (`settings/stage`; `settings/safety` is on AI agents). The app opens it from the step.
 */
export const STEP_PLACES = [
  'service',
  'mixer',
  'recordings',
  'rooms',
  'stream',
  'agents',
  'settings/devices',
  'settings/console-setup',
  'settings/safety',
  'settings/stage',
  'settings/people',
  'settings/equipment',
] as const

export type StepPlace = (typeof STEP_PLACES)[number]

export const isStepPlace = (value: string): value is StepPlace =>
  (STEP_PLACES as readonly string[]).includes(value)
