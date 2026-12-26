/**
 * Setup's sections, in the order its rail shows them. Kept apart from what
 * each one shows (setupSections.tsx): reading the address needs their names
 * at the app's start, which would otherwise carry every section's page.
 */
export const SETUP_SECTION_KEYS = [
  'devices',
  'console-setup',
  'stage',
  'people',
  'equipment',
  'playbooks',
] as const

export type SetupSection = (typeof SETUP_SECTION_KEYS)[number]
