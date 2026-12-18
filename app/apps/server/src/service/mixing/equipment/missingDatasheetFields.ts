import {
  MIC_DATASHEET_FIELDS,
  SPEAKER_DATASHEET_FIELDS,
  STAGE_MIC_DATASHEET_FIELDS,
} from './datasheetFields'
import type { EquipmentProfile } from './types'

/** The datasheet fields still empty, for an agent to fill from the maker's datasheet. */
export function missingDatasheetFields(profile: EquipmentProfile): string[] {
  const fields: readonly string[] =
    profile.kind === 'speaker'
      ? SPEAKER_DATASHEET_FIELDS
      : profile.purpose === 'stage'
        ? STAGE_MIC_DATASHEET_FIELDS
        : MIC_DATASHEET_FIELDS
  return fields.filter(
    (field) =>
      (profile as unknown as Record<string, unknown>)[field] === undefined,
  )
}
