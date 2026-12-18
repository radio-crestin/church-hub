import type { SignInProvider } from './SignInProvider'

const SUFFIX: Record<SignInProvider, string> = {
  google: '',
  apple: '-apple',
  email: '-email',
}

/** A provider button's test id: Google's is `testId`, the others' add `-apple`, `-email`. */
export function providerTestId(testId: string, provider: SignInProvider) {
  return `${testId}${SUFFIX[provider]}`
}
