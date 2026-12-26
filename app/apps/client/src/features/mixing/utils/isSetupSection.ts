import {
  SETUP_SECTION_KEYS,
  type SetupSection,
} from '../components/setup/setupSectionKeys'

export function isSetupSection(value: unknown): value is SetupSection {
  return SETUP_SECTION_KEYS.includes(value as SetupSection)
}
