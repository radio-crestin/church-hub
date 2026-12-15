import { createFileRoute } from '@tanstack/react-router'

import { ChatPage } from '~/features/chat'
import { warmChatPage } from '~/features/chat/loaders/warmChatPage'

export const Route = createFileRoute('/chat/')({
  component: ChatPage,
  loader: () => warmChatPage(),
})
