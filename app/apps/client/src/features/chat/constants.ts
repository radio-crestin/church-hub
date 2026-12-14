export const CHAT_QUERY_KEY = ['chat', 'messages'] as const

/** The longest message, as the server allows. */
export const CHAT_MESSAGE_MAX_LENGTH = 500

/** The most messages kept on the page, as the server lists. */
export const CHAT_LIST_LIMIT = 200

/** The operator's one-tap answers (chat:quickReplies.*). */
export const QUICK_REPLY_KEYS = ['ok', 'comingUp', 'notNow'] as const
