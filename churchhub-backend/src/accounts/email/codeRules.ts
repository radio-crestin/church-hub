/** better-auth's routes that send a code, and that sign in with one. */
export const SEND_CODE_PATH = '/email-otp/send-verification-otp'
export const CODE_SIGN_IN_PATH = '/sign-in/email-otp'

/** A code works this long, and dies after this many tries. */
export const CODE_SECONDS = 10 * 60
export const CODE_TRIES = 5

/**
 * Per network address, in this process's memory (better-auth's rate
 * limit): codes asked, and codes tried, in 10 minutes. A church's Wi-Fi is
 * many people.
 */
export const CODE_RATE_LIMITS = {
  [SEND_CODE_PATH]: { window: 600, max: 10 },
  [CODE_SIGN_IN_PATH]: { window: 600, max: 30 },
}
