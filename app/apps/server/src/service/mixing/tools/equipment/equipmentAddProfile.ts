import { z } from 'zod'

import { commonFields, micFields, speakerFields } from './profileFields'
import { MixingInputError } from '../../console/mixingErrors'
import {
  builtInModels,
  calibrationOffer,
  type EquipmentInput,
  missingDatasheetFields,
  saveProfile,
} from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentAddProfileTool = defineTool({
  name: 'equipment_add_profile',
  description: `Save a product profile from its datasheet (creates it, or updates the fields you pass): kind "mic" for a measurement mic or a stage mic (purpose "stage": a vocal or instrument mic the library does not have yet), kind "speaker" for any loudspeaker. Built-in models (${builtInModels().join(', ')}) start from their checked datasheet values, and the saved copy stands in for the built-in one. For any other model, or when the result lists missingFields, look up the maker's datasheet and call this again with those fields and specSources; leave out what the datasheet does not state and say so in notes. Fields marked "mic:" or "speaker:" apply only to that kind. Measurement mics: then import a calibration file with equipment_import_calibration (the person's per-unit file if they have one, else the official generic one in calibrationOffer). Stage mics: give frequencyResponse only from a datasheet chart or a published measurement, with its source (or import a file with equipment_import_mic_response); a stage input links to a mic by its profile id.`,
  input: z.object({ ...commonFields, ...micFields, ...speakerFields }),
  permission: 'mixing.setup',
  run: (input) => {
    const foreign = Object.keys(
      input.kind === 'mic' ? speakerFields : micFields,
    ).filter((field) => (input as Record<string, unknown>)[field] !== undefined)
    if (foreign.length) {
      throw new MixingInputError(
        `Not ${input.kind} fields: ${foreign.join(', ')}`,
      )
    }
    const profile = saveProfile(input as EquipmentInput)
    const missingFields = missingDatasheetFields(profile)
    return {
      profile,
      missingFields,
      ...(profile.kind === 'mic' &&
        profile.purpose !== 'stage' &&
        !profile.calibration && {
          calibrationOffer: calibrationOffer(profile),
        }),
      ...(missingFields.length > 0 && {
        hint: 'Fill missingFields from the datasheet, then call equipment_add_profile again with the same kind and name; skip the fields the datasheet does not give.',
      }),
    }
  },
})
