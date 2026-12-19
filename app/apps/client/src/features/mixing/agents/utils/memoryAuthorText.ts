import type { TFunction } from 'i18next'

import type { MemoryRow } from '../memoryTypes'

/** Who wrote a row: "You", or the agent's name, and "edited by you" when a person rewrote an agent's row. */
export function memoryAuthorText(row: MemoryRow, t: TFunction): string {
  const by =
    row.author === 'user'
      ? t('mixing:agents.memory.you')
      : row.agent || t('mixing:agents.memory.anAgent')
  return row.editedOn
    ? `${by}, ${t('mixing:agents.memory.editedByYou', { date: row.editedOn })}`
    : by
}
