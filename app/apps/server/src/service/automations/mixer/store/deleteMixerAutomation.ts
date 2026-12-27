import { getRawDatabase } from '../../../../db'

/** Removes a mixer automation; false when there was none. */
export function deleteMixerAutomation(id: number): boolean {
  return (
    getRawDatabase().query('DELETE FROM mixer_automations WHERE id = ?').run(id)
      .changes > 0
  )
}
