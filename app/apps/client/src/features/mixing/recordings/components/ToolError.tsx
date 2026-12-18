import { CircleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MixingRequestError } from '../../service/MixingRequestError'
import { errorPlanText } from '../../utils/errorPlanText'
import { mixingErrorKey } from '../../utils/mixingErrorKey'
import { planText } from '../../utils/planText'

/** Statuses whose server message is for the operator: bad input, a state conflict. */
const OWN_WORDS = new Set([400, 404, 409, 422])

/**
 * Why a recordings tool refused, with an alert icon so it doesn't read as
 * content: the server's PlanText when it gave one, the app's words for a
 * known status, and the server's own message only for an unknown refusal.
 */
export function ToolError({ error }: { error: unknown }) {
  const { t } = useTranslation('mixing')
  if (!error) return null
  const said = errorPlanText(error)
  const text = said
    ? planText(said, t)
    : error instanceof MixingRequestError && OWN_WORDS.has(error.status)
      ? error.message
      : t(mixingErrorKey(error))
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-fg">
      <CircleAlert
        aria-hidden="true"
        strokeWidth={1.75}
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-label"
      />
      <span className="min-w-0">{text}</span>
    </p>
  )
}
