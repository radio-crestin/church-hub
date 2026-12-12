import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { AccessLinkForm } from './AccessLinkForm'
import { useAccessLinks } from '../hooks/useAccessLinks'
import type { CreateAccessLinkInput } from '../service/accessLinksApi'
import type { AccessLinkInfo } from '../types'

const logger = createLogger('access-links')

/** The share dialog's access step: pick the user, make the link. */
export function AccessLinkStep({
  onCreated,
}: {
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
      showToast(
        t('sections.sharing.access.createError', {
          error: error instanceof Error ? error.message : String(error),
        }),
        'error',
      )
    }
  }

  return (
    <AccessLinkForm
      creating={create.isPending}
      onCreate={(input) => void make(input)}
    />
  )
}
