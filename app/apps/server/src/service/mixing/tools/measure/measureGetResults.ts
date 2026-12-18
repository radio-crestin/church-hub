import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { readResultsView } from '../../measure/results/readResultsView'
import { measurementIdInput } from '../../measure/schemas'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const measureGetResultsTool = defineTool({
  name: 'measure_get_results',
  description:
    "What an analysed measurement found, in short: each speaker's averaged response (freqHz, measuredDb) with its target and suggested corrections (PEQ, gain, delay, polarity) and the EQ now applied from it, the peaks and dips with the room mode near each, the RT60 per octave band and the alignment delays. `analysed: false` until measure_analyze ran. Read it before measure_apply_corrections to explain the suggestions to the user.",
  input: z.object({ roomId: roomIdInput, measurementId: measurementIdInput }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId, measurementId }) =>
    readResultsView(requireRoom(roomId).id, measurementId),
})
