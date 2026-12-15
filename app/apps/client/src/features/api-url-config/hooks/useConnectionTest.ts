import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { startAppOn } from '~/features/app-links/service/startAppOn'
import { inviteAddressOf } from '~/features/phone-join/service/inviteAddressOf'
import { isValidApiUrl, testApiConnection } from '~/service/api-url'
import { pastedLink } from '~/utils/pastedLink'

export type ConnectionStatus = 'idle' | 'testing' | 'success' | 'error'

/**
 * Tests a server or pairing link before the phone saves it: the status and
 * the error to show, shared by the first-run setup, Settings > Connection and
 * the reconnect dialog. An invite to a church (the hub's `/join#…` link) is
 * no server's address: the app opens it, and its join page connects the
 * phone or says why it can't (features/phone-join).
 */
export function useConnectionTest() {
  const { t } = useTranslation('settings')
  const [status, setStatus] = useState<ConnectionStatus>('idle')
  const [errorMessage, setErrorMessage] = useState('')

  /** True when the Church Hub server at `link` answered. */
  const test = async (link: string) => {
    const target = pastedLink(link)
    if (!target) {
      setErrorMessage(t('sections.apiUrl.errors.emptyUrl'))
      return false
    }
    const invite = inviteAddressOf(target)
    if (invite) {
      setStatus('testing')
      startAppOn(invite)
      return false
    }
    if (!isValidApiUrl(target)) {
      setErrorMessage(t('sections.apiUrl.errors.invalidUrl'))
      return false
    }

    setStatus('testing')
    setErrorMessage('')
    const result = await testApiConnection(target)
    if (result.success) {
      setStatus('success')
      return true
    }
    setStatus('error')
    setErrorMessage(
      result.notChurchHub
        ? t('sections.apiUrl.errors.notChurchHub')
        : result.error || t('sections.apiUrl.errors.connectionFailed'),
    )
    return false
  }

  const reset = () => {
    setStatus('idle')
    setErrorMessage('')
  }

  return {
    status,
    isLoading: status === 'testing',
    errorMessage,
    setErrorMessage,
    test,
    reset,
  }
}
