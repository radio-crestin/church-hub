import { UNNAMED_AGENT } from './memoryText'

/** An agent's name as a row's mark shows it: no brackets or semicolons, which end the mark. */
export function agentMarkName(agent: string | null): string {
  return agent?.replace(/[();]/g, '').trim() || UNNAMED_AGENT
}
