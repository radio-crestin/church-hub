import { findKnownEquipment } from './findKnownEquipment'
import type { CalibrationDownload, MicProfile } from './types'

/** What to tell an agent about calibrating a measurement mic that has no calibration yet. */
export function calibrationOffer(mic: MicProfile): {
  downloads: CalibrationDownload[]
  hint: string
} {
  const known = findKnownEquipment(mic.name, 'mic')
  const downloads =
    mic.calibrationDownloads ??
    (known?.kind === 'mic' ? known.calibrationDownloads : undefined) ??
    []
  return {
    downloads,
    hint: downloads.length
      ? 'Ask whether the person has a per-unit calibration file for their mic (it wins). If not, import the official generic one: equipment_import_calibration {micId, source: downloads[0].url}.'
      : "Ask whether the person has a calibration file (per-unit, from the maker or a calibration service) and import it with equipment_import_calibration. Otherwise look for a generic one on the maker's product page (Downloads).",
  }
}
