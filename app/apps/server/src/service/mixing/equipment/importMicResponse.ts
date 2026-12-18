import { getProfile } from './getProfile'
import { parseMicResponse } from './parseMicResponse'
import { readEquipmentFile } from './readEquipmentFile'
import { setMicResponse } from './setMicResponse'
import type { EquipmentFileSource, MicProfile, ResponseCurve } from './types'

/** Imports a mic's frequency response (a datasheet curve or a measurement) into its profile. */
export async function importMicResponse(
  micIdOrName: string,
  from: EquipmentFileSource,
  curveSource?: string,
): Promise<{ mic: MicProfile; curve: ResponseCurve; warnings: string[] }> {
  const { id } = getProfile(micIdOrName, 'mic')
  const file = await readEquipmentFile(from)
  const parsed = await parseMicResponse(file)
  const member = parsed.member ? ` (${parsed.member})` : ''
  const curve: ResponseCurve = {
    points: parsed.points,
    source: curveSource?.trim() || `imported from ${file.source}${member}`,
    note: `${parsed.minHz}-${parsed.maxHz} Hz, normalised to 0 dB at 1 kHz`,
    importedAt: new Date().toISOString(),
  }
  return {
    mic: setMicResponse(id, curve),
    curve,
    warnings: parsed.warnings,
  }
}
