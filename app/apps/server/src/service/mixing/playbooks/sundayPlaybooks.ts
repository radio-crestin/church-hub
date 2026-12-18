/**
 * The Sunday: the built-in playbooks that take an operator from an empty
 * room to a service mixed and put away, in order. The others go deeper into
 * one of their steps.
 */
export const SUNDAY_PLAYBOOK_IDS = [
  'room-setup',
  'prepare-sunday',
  'power-up',
  'soundcheck',
  'run-service',
  'shut-down',
] as const
