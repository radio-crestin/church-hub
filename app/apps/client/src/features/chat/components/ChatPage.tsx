import { useTranslation } from 'react-i18next'

import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PageHeader } from '~/ui/page'
import { ChatConversation } from './ChatConversation'

/** Messages: the worship team and the control room write to each other. */
export function ChatPage() {
  const { t } = useTranslation('chat')
  return (
    <PagePermissionGuard permission="chat.use">
      <div
        data-testid="chat-page"
        className="flex h-full min-h-0 flex-col gap-4"
      >
        <PageHeader title={t('title')} description={t('description')} />
        <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-panel p-3">
          <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col">
            <ChatConversation variant="page" />
          </div>
        </div>
      </div>
    </PagePermissionGuard>
  )
}
