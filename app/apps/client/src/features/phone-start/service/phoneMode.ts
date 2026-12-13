import { isDemoPage } from '~/features/demo/demoPaths'

/**
 * The server the phone app runs itself when it has no church computer:
 * - `guest`: used without an account, its data kept on the phone
 * - `demo`: the demo church, kept nowhere (`/demo`, features/demo)
 */
export type PhoneMode = 'guest' | 'demo'

const GUEST_CHOSEN_KEY = 'church-hub-phone-guest'
const GUEST_LOOK_KEY = 'church-hub-phone-guest-look'
const SAMPLE_SONGS_KEY = 'church-hub-phone-guest-samples'

/** The first screen's language and theme, which the guest's app goes on in. */
export interface FirstScreenLook {
  language: string
  theme: string
}

/** The mode picked on the phone's first screen (or the demo's page); null: none. */
export function chosenPhoneMode(): PhoneMode | null {
  if (isDemoPage()) return 'demo'
  return localStorage.getItem(GUEST_CHOSEN_KEY) === '1' ? 'guest' : null
}

/** Used without an account from now on, in the first screen's look. */
export function chooseGuest(look: FirstScreenLook): void {
  localStorage.setItem(GUEST_CHOSEN_KEY, '1')
  localStorage.setItem(GUEST_LOOK_KEY, JSON.stringify(look))
}

/** The first screen's look, once: the guest's next start takes it on. */
export function takeFirstScreenLook(): Partial<FirstScreenLook> {
  const look = localStorage.getItem(GUEST_LOOK_KEY)
  localStorage.removeItem(GUEST_LOOK_KEY)
  return look ? JSON.parse(look) : {}
}

export function forgetGuestChoice(): void {
  localStorage.removeItem(GUEST_CHOSEN_KEY)
}

/** Whether the guest's library got the sample songs (they come once). */
export function sampleSongsAdded(): boolean {
  return localStorage.getItem(SAMPLE_SONGS_KEY) === '1'
}

export function markSampleSongsAdded(): void {
  localStorage.setItem(SAMPLE_SONGS_KEY, '1')
}
