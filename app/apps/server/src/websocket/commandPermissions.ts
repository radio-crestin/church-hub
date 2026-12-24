import { SCREEN_VIEWERS } from './sendWhereHeld'
import type { Permission } from '../service/users'

/** The commands a page sends by name, and who may send each. */
const BY_TYPE: Record<string, readonly Permission[]> = {
  // Recording a shortcut pauses the MIDI shortcuts: the shortcut settings.
  shortcut_recording_start: ['settings.edit'],
  shortcut_recording_stop: ['settings.edit'],
  // A template's unsaved design, drawn on its screens: who edits screens.
  slide_template_preview: ['displays.edit'],
  // How large a screen's window draws it: who may open one.
  screen_size: SCREEN_VIEWERS,
}

/** The command families, by their prefix. */
const BY_PREFIX: readonly [string, readonly Permission[]][] = [
  // The church computer's music: the Music page.
  ['music_', ['music.use']],
  // The MIDI controller's lights, as connecting it (routes/midi-permissions).
  ['midi_', ['control_room.control', 'settings.edit']],
]

/**
 * Who may send a command over /ws (any one of the permissions), or null
 * for one no one may send: it is refused. `ping` is answered before this.
 */
export function commandPermissions(type: string): readonly Permission[] | null {
  const byType = BY_TYPE[type]
  if (byType) return byType
  return BY_PREFIX.find(([prefix]) => type.startsWith(prefix))?.[1] ?? null
}
