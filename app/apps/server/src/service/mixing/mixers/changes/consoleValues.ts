import type { SavedConsole } from '../../consoles/types'

const json = (value: unknown) => (value ? JSON.stringify(value) : '')

/** A saved console's own settings, by the param they are logged under: '' for one it hasn't set. */
export const consoleValues = (saved: SavedConsole): Record<string, string> => ({
  name: saved.name,
  address: json({ kind: saved.kind, host: saved.host, port: saved.port }),
  roomId: saved.roomId ?? '',
  soloLoop: json(saved.soloLoop),
})
