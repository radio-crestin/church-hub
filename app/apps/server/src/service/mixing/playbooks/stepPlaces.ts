/**
 * Where a step is done (`**Opens:**`): one of Mixer's tabs, the stream's mix
 * (`stream`: the virtual mixer, on the first tab), or a page of Settings ›
 * Mixing (`settings/stage`; `settings/safety` is on AI agents). The app opens
 * it from the step.
 */
export const STEP_PLACES = [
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

/**
 * A place as a playbook names it. The Service view is gone (v0.1.120), and a
 * church's own playbooks may still name it: the faders are where it was.
 */
export const readStepPlace = (value: string) =>
  (value === 'service' ? 'mixer' : value) as StepPlace
