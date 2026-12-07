/**
 * Why a translation could not start or stopped working, as a code the
 * client turns into a message in the operator's language.
 */
export type TranslationErrorCode =
  | 'api_key_missing'
  | 'api_key_invalid'
  | 'quota_exceeded'
  | 'network'
  | 'no_target_language'
  | 'unknown'

/** Each provider's wording for a code, most specific first. */
const PATTERNS: [TranslationErrorCode, RegExp][] = [
  [
    'api_key_invalid',
    /invalid_api_key|incorrect api key|api key not valid|api_key_invalid|unauthori[sz]ed|\b401\b/i,
  ],
  [
    'quota_exceeded',
    /insufficient_quota|quota|resource_exhausted|rate.?limit|billing|\b429\b/i,
  ],
  [
    'network',
    /enotfound|econnrefused|econnreset|etimedout|eai_again|getaddrinfo|network|could not connect|failed to connect|connection failed|timed out/i,
  ],
]

/** The code for an engine's error text (OpenAI and Gemini word them differently). */
export function translationErrorCode(message: string): TranslationErrorCode {
  return PATTERNS.find(([, pattern]) => pattern.test(message))?.[0] ?? 'unknown'
}
