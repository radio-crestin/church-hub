/** Every query of the chat: a `chat_changed` ping asks them all again. */
export const CHAT_QUERY_KEY = ['chat'] as const

export const CHAT_ROOMS_QUERY_KEY = ['chat', 'rooms'] as const

export const chatMessagesQueryKey = (roomId: number) =>
  ['chat', 'messages', roomId] as const

export const chatLinksQueryKey = (roomId: number) =>
  ['chat', 'links', roomId] as const

/** The longest message, as the server allows. */
export const CHAT_MESSAGE_MAX_LENGTH = 500

/** The longest room name, and guest name, as the server allows. */
export const CHAT_NAME_MAX_LENGTH = 40

/** The most messages kept on the page, as the server lists. */
export const CHAT_LIST_LIMIT = 200
