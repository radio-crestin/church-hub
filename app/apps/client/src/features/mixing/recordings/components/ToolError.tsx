import { useTranslation } from 'react-i18next'

import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingErrorKey } from '../../utils/mixingErrorKey'

/** Statuses whose server message is for the operator: bad input, a state conflict. */
const OWN_WORDS = new Set([400, 404, 409, 422])

/** Why a recordings tool refused, in a quiet line: the server's own words when they are about this action. */
export function ToolError({ error }: { error: unknown }) {
  const { t } = useTranslation('mixing')
  if (!error) return null
  const text =
    error instanceof MixingRequestError && OWN_WORDS.has(error.status)
      ? error.message
      : t(mixingErrorKey(error))
  return (
    <p role="alert" className="text-sm text-fg-body">
      {text}
    </p>
  )
}
