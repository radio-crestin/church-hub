/**
 * Why the translation can't start or stopped, as the server names it
 * (`code` of POST /api/live-translation/start, `errorCode` of the state),
 * plus `not_allowed` for a user without the right to start it.
 */
export type TranslationProblemCode =
  | 'api_key_missing'
  | 'api_key_invalid'
  | 'quota_exceeded'
  | 'network'
  | 'no_target_language'
  | 'sound_card'
  | 'not_allowed'
  | 'unknown'

export interface TranslationProblem {
  code: TranslationProblemCode
  /** The provider's own words, shown only when the code says nothing more. */
  detail?: string
}

const KEY_PROBLEMS: TranslationProblemCode[] = [
  'api_key_missing',
  'api_key_invalid',
]

/** Whether the fix is in the API key field. */
export function isKeyProblem(code: TranslationProblemCode): boolean {
  return KEY_PROBLEMS.includes(code)
}

/**
 * The i18n key of the problem's message: a key problem names the way to
 * fix it, which for a user who may not change settings is to ask an admin.
 */
export function problemMessageKey(
  code: TranslationProblemCode,
  mayEditSettings: boolean,
): string {
  const asksAdmin = isKeyProblem(code) && !mayEditSettings
  return `problems.${code}${asksAdmin ? '_admin' : ''}`
}
