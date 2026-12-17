import {
  SETUP_SECTIONS,
  type SetupSection,
} from '../components/setup/setupSections'

export function isSetupSection(value: unknown): value is SetupSection {
  return SETUP_SECTIONS.some((section) => section.key === value)
}
