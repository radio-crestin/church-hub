import { createContext } from 'react'

export interface UnsentMessage {
  text: string
  /** Files saved in the session, to go with it. */
  files: string[]
}

export interface UnsentMessages {
  of: (terminalId: string) => UnsentMessage
  keep: (terminalId: string, message: UnsentMessage) => void
  /** Forgets those to sessions closed since. */
  keepOnly: (terminalIds: string[]) => void
}

export const NO_MESSAGE: UnsentMessage = { text: '', files: [] }

/** What is written to each agent and not sent yet (useUnsentMessages). */
export const UnsentMessagesContext = createContext<UnsentMessages>({
  of: () => NO_MESSAGE,
  keep: () => {},
  keepOnly: () => {},
})
