import { useTranslation } from 'react-i18next'

import { hasPcTools } from '~/features/app-runtime'
import { ChatCloudLinkHint, CloudChatKeyHint } from '~/features/chat-cloud'
import { ShareButton } from '~/features/shared-links'
import { useIsPhone } from '~/hooks/useIsPhone'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PageHeader } from '~/ui/page'
import { ChatPhoneHeader } from './ChatPhoneHeader'
import { ChatRooms } from './ChatRooms'

/**
 * Messages: the worship team and the control room write to each other, in
 * rooms. "Share" (RO "Invită") gives someone access as the worship team.
 */
export function ChatPage() {
  const { t } = useTranslation('chat')
  const isPhone = useIsPhone()
  const share = hasPcTools() && (
    <ShareButton
      start={{ kind: 'access', account: 'worship_team' }}
      testId="chat-invite"
    />
  )
  return (
    <PagePermissionGuard permission="chat.use">
      {/* It fits the screen on a phone too: only the messages scroll, the
          box to write one stays at the bottom. */}
      <div
        data-testid="chat-page"
        data-fits-page
        className="flex h-full min-h-0 flex-col gap-4"
      >
        {isPhone ? (
          <ChatPhoneHeader share={share} />
        ) : (
          <PageHeader title={t('title')} actions={share} />
        )}
        <ChatCloudLinkHint />
        <CloudChatKeyHint />
        <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-panel p-3">
          <ChatRooms />
        </div>
      </div>
    </PagePermissionGuard>
  )
}
