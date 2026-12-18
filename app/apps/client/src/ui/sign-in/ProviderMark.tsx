import { Mail } from 'lucide-react'

import { AppleMark } from './AppleMark'
import { GoogleMark } from './GoogleMark'
import type { SignInProvider } from './SignInProvider'

/** The provider's own mark (Apple's, Google's "G"), or an envelope for email. */
export function ProviderMark({
  provider,
  className,
}: {
  provider: SignInProvider
  className: string
}) {
  if (provider === 'apple') return <AppleMark className={className} />
  if (provider === 'google') return <GoogleMark className={className} />
  return <Mail className={className} aria-hidden="true" />
}
