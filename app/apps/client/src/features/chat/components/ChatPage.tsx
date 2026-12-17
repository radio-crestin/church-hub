import { useTranslation } from 'react-i18next'

import { ChatCloudLinkHint, CloudChatKeyHint } from '~/features/chat-cloud'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PageHeader } from '~/ui/page'
import { ChatRooms } from './ChatRooms'

/** Messages: the worship team and the control room write to each other, in rooms. */
export function ChatPage() {
  const { t } = useTranslation('chat')
  return (
    <PagePermissionGuard permission="chat.use">
      <div
        data-testid="chat-page"
        className="flex h-full min-h-0 flex-col gap-4"
      >
        <PageHeader title={t('title')} />
        <ChatCloudLinkHint />
        <CloudChatKeyHint />
        <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-panel p-3">
          <ChatRooms />
        </div>
      </div>
    </PagePermissionGuard>
  )
}
