import { useTranslation } from 'react-i18next'

import type { DefaultAccountKey } from '~/features/users/types'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { AccessLinkForm } from './AccessLinkForm'
import { useAccessLinks } from '../hooks/useAccessLinks'
import {
  AccessLinkError,
  type CreateAccessLinkInput,
} from '../service/accessLinksApi'
import type { AccessLinkInfo } from '../types'

const logger = createLogger('access-links')

/** What to tell the operator about a link not made, by the server's code. */
function failureMessage(error: unknown) {
  const code = error instanceof AccessLinkError ? error.code : undefined
  if (code === 'not_allowed') return 'sections.sharing.access.notAllowed'
  if (code === 'unknown_user') return 'sections.sharing.access.userGone'
  if (code === 'not_connected') return 'sections.sharing.access.notConnected'
  return 'sections.sharing.access.createError'
}

/**
 * The share dialog's access step: pick the user (the default `account`
 * picked at first, when the church still has it), make the link.
 */
export function AccessLinkStep({
  account,
  onCreated,
}: {
  account?: DefaultAccountKey
  onCreated: (link: AccessLinkInfo) => void
}) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { create } = useAccessLinks({ enabled: false })

  const make = async (input: CreateAccessLinkInput) => {
    try {
      onCreated(await create.mutateAsync(input))
    } catch (error) {
      logger.error('Access link not made', error)
      showToast(t(failureMessage(error)), 'error')
    }
  }

  return (
    <AccessLinkForm
      account={account}
      creating={create.isPending}
      onCreate={(input) => void make(input)}
    />
  )
}
