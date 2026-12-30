/**
 * Every kind of sign-in, by the prefix its token has: an account's, a page's,
 * a network code's, an access link's, a screen's, a cloud device's, the
 * desktop app's own.
 */
const SIGN_INS = /(?<![a-z])(usr|pag|cod|acc|scr|dev|sys)_[\w-]{12,}/g

/**
 * A text for the log, its sign-ins unreadable. An address may hold one
 * (/api/auth/user/<token>), and who reads the log could sign in with it.
 */
export const maskSignIns = (text: string) => text.replace(SIGN_INS, '$1_***')
