import type { MemorySource } from './types'

/** The agent's own memory, one for this church across every console and room: how they like to mix. No summary sections. */
export function agentMemorySource(): MemorySource {
  return {
    target: { scope: 'agent', key: 'agent' },
    title: 'Agent memory',
    what: 'how this church likes to mix: their preferences, habits and rules, for every console and room, kept across sessions.',
    when: 'at the start of every session (agent_memory_get), before the device and room memory; add a row when someone states a preference or a rule (agent_memory_add_observation).',
    getTool: 'agent_memory_get',
    label: 'agent memory',
    sections: () => [],
  }
}
