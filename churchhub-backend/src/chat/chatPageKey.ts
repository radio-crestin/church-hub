/** Seqs in keys are zero-padded, so the bucket lists pages in seq order. */
const SEQ_DIGITS = 12

/** Where a church's chat log lives in the (private) states bucket. */
export const chatPrefix = (churchId: string): string => `chat/${churchId}/`

/** The page whose first message is `firstSeq`. */
export const chatPageKey = (churchId: string, firstSeq: number): string =>
  `${chatPrefix(churchId)}${String(firstSeq).padStart(SEQ_DIGITS, '0')}.bin`

/** The first seq a page key names. */
export const firstSeqOf = (key: string): number =>
  Number(key.slice(key.lastIndexOf('/') + 1, -'.bin'.length))

/** What the pages are sealed for: a key of their own (stateCipherKey). */
export const CHAT_PAGE_INFO = 'church-hub-chat-log-v1'
