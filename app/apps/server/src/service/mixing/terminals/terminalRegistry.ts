import { TerminalSession } from './stream/TerminalSession'

/** The terminals running now, by id (AI Mixing's Terminals). */
export const terminalRegistry = new Map<string, TerminalSession>()
