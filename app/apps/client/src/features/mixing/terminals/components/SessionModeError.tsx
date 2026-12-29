import { useTranslation } from 'react-i18next'

import { MixingRequestError } from '../../service/MixingRequestError'

/** Why the view didn't switch: while the agent works on a turn the server refuses it (409), so stop it first. */
export function SessionModeError({ error }: { error: Error }) {
  const { t } = useTranslation('mixing')
  const busy = error instanceof MixingRequestError && error.status === 409
  return (
    <p
      role="alert"
      data-testid="mixing-session-mode-error"
      className="shrink-0 border-b border-line px-3 py-1.5 text-sm text-fg-label"
    >
      {busy ? t('terminals.mode.busy') : error.message}
    </p>
  )
}
