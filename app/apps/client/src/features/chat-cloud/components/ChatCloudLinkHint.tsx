import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'
import { fetchPcChatCloudStatus } from '../service/fetchPcChatCloudStatus'

/**
 * On the church computer's chat, for whoever sets the church up: a church
 * not linked to Church Hub Cloud is offered the link, so its chat goes on
 * with the computer off. Shows nothing otherwise.
 */
export function ChatCloudLinkHint() {
  const { t } = useTranslation('chat')
  const { hasPermission } = usePermissions()
  const { data: status } = useQuery({
    queryKey: ['chat', 'cloud-status'],
    queryFn: fetchPcChatCloudStatus,
    enabled: hasChurchPc() && hasPermission('settings.edit'),
  })
  if (status !== 'unlinked') return null
  return (
    <p data-testid="chat-cloud-link-hint" className="text-sm text-fg-label">
      {t('cloud.linkHint')}{' '}
      <Link
        to="/settings/cloud"
        className="font-medium text-focus hover:underline"
      >
        {t('cloud.linkAction')}
      </Link>
    </p>
  )
}
