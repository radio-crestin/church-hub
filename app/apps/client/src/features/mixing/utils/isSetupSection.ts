import type { SetupSection } from '../types'

/** Setup's sections, in the order its list shows them. */
export const SETUP_SECTIONS: SetupSection[] = [
  'devices',
  'safety',
  'playbooks',
  'terminals',
  'settings',
]

export function isSetupSection(value: unknown): value is SetupSection {
  return SETUP_SECTIONS.includes(value as SetupSection)
}
