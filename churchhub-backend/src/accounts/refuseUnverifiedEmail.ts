/**
 * better-auth's `user.validateUserInfo`: a sign-in, a new account or a
 * login joining an account goes ahead only with an email its provider
 * verified, so nothing is ever joined on an email nobody proved.
 */
export function refuseUnverifiedEmail({ user }: { user: { emailVerified?: boolean } }) {
  if (user.emailVerified === true) return
  return { error: 'unverified_account', errorDescription: 'The provider has not verified this email' }
}
