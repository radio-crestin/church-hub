import { isLocalhost, isWebApp } from '~/config'
import { BUILTIN_ITEMS } from '~/features/sidebar-config/constants'
import type { BuiltInMenuItemId } from '~/features/sidebar-config/types'

/** Set by the server on a new database; the onboarding clears it. */
export const ONBOARDING_PENDING_KEY = 'onboarding_pending'

export const ONBOARDING_QUERY_KEY = ['settings', ONBOARDING_PENDING_KEY]

/** The side-menu pages the onboarding offers, in menu order. */
const OFFERED_FEATURES: BuiltInMenuItemId[] = [
  'present',
  'songs',
  'bible',
  'schedules',
  'gallery',
  'livestream',
  'music',
  'song_key',
  'live_translation',
]

/** The offered pages this app can open: the web app leaves out the PC's own. */
export const ONBOARDING_FEATURES = OFFERED_FEATURES.filter(
  (id) => !(isWebApp && BUILTIN_ITEMS[id].pcOnly),
)

const ALL_STEPS = ['welcome', 'features', 'cloud', 'done'] as const

export type OnboardingStep = (typeof ALL_STEPS)[number]

/**
 * The steps this app goes through. Cloud sign-in is set up on the church PC
 * itself (as in Settings › Backup), so the web app and phones leave it out.
 */
export const ONBOARDING_STEPS: OnboardingStep[] = ALL_STEPS.filter(
  (step) => step !== 'cloud' || isLocalhost(),
)
