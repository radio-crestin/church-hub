const CODE = /^[a-z_]{1,64}$/

/** Codes said another way, so clients read one word per reason. */
const SAME_AS: Record<string, string> = {
  // Apple's cancel, named as Google's.
  user_cancelled_authorize: 'access_denied',
  // better-auth's refusal to join an unverified email to the account of that email.
  account_not_linked: 'unverified_account',
}

/**
 * Why a sign-in failed, as clients read it: a cancel is `access_denied`,
 * an email the provider hasn't verified `unverified_account`,
 * better-auth's other codes lowercased, anything else `sign_in_failed`.
 */
export function signInErrorCode(error: string): string {
  const code = error.toLowerCase()
  if (SAME_AS[code]) return SAME_AS[code]
  return CODE.test(code) ? code : 'sign_in_failed'
}
