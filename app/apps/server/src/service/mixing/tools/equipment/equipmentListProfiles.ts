import { z } from 'zod'

import { listProfiles } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentListProfilesTool = defineTool({
  name: 'equipment_list_profiles',
  description:
    'List the equipment profiles, optionally of one kind: the built-in mics and speakers (builtIn true until someone saves a copy) and the ones people and agents added.',
  input: z.object({ kind: z.enum(['mic', 'speaker']).optional() }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ kind }) =>
    listProfiles(kind).map((p) => ({
      id: p.id,
      kind: p.kind,
      name: p.name,
      builtIn: Boolean(p.builtIn),
      updatedAt: p.updatedAt || null,
      ...(p.kind === 'mic'
        ? {
            purpose: p.purpose ?? 'measurement',
            connection: p.connection,
            phantomPower: p.phantomPower,
            calibration: p.calibration
              ? {
                  type: p.calibration.type,
                  serial: p.calibration.serial,
                  orientationDeg: p.calibration.orientationDeg,
                }
              : null,
          }
        : {
            category: p.category,
            amplification: p.amplification,
            maxSplDb: p.maxSplDb,
          }),
    })),
})
