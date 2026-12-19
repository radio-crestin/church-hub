import { isLocalhost } from '~/config'
import type { BuiltInMenuItemId } from '~/features/sidebar-config/types'

/** Set by the server on a new database; the onboarding clears it. */
export const ONBOARDING_PENDING_KEY = 'onboarding_pending'

export const ONBOARDING_QUERY_KEY = ['settings', ONBOARDING_PENDING_KEY]

/** The side-menu pages the onboarding offers, in menu order. */
export const ONBOARDING_FEATURES: BuiltInMenuItemId[] = [
  'present',
  'songs',
  'bible',
  'schedules',
  'gallery',
  'livestream',
  'music',
  'song_key',
  'live_translation',
  'mixing',
]

const ALL_STEPS = ['welcome', 'features', 'cloud', 'church', 'done'] as const

export type OnboardingStep = (typeof ALL_STEPS)[number]

/** The steps only the church PC has: they need its cloud sign-in. */
const CLOUD_STEPS: readonly OnboardingStep[] = ['cloud', 'church']

/**
 * The steps this app goes through. Cloud sign-in (and the church's name,
 * once signed in) is set up on the church PC itself (as in Settings ›
 * Backup), so the web app and phones leave them out.
 */
export const ONBOARDING_STEPS: OnboardingStep[] = ALL_STEPS.filter(
  (step) => !CLOUD_STEPS.includes(step) || isLocalhost(),
)

/** The church step's form, submitted by the footer's Save. */
export const CHURCH_FORM_ID = 'onboarding-church-form'

/** The church step's save, so the footer's Save can spin while it runs. */
export const CHURCH_SAVE_KEY = ['onboarding', 'church-save']
