/**
 * The states a playbook step can name in `**Check:**`: Church Hub reads
 * each from the app itself (checks/playbookChecks), so the step shows done
 * without anyone ticking it.
 */
export const PLAYBOOK_CHECK_IDS = [
  'console-connected',
  'room-ready',
  'stage-planned',
  'console-setup-applied',
  'preacher-channel-set',
  'obs-connected',
  'recording-running',
  'no-playback',
  'scene-saved-today',
] as const

export type PlaybookCheckId = (typeof PLAYBOOK_CHECK_IDS)[number]

export const isPlaybookCheckId = (value: string): value is PlaybookCheckId =>
  (PLAYBOOK_CHECK_IDS as readonly string[]).includes(value)
