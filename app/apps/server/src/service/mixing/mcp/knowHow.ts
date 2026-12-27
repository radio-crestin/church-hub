import { parseCommand } from './parseCommand'
import { getServerPort } from '../../../utils/serverPort'
import analyzePython from '../know-how/commands/analyze-python.md' with {
  type: 'text',
}
import hostFx from '../know-how/commands/host-fx.md' with { type: 'text' }
import mixingAnalyze from '../know-how/commands/mixing-analyze.md' with {
  type: 'text',
}
import mixingBusses from '../know-how/commands/mixing-busses.md' with {
  type: 'text',
}
import mixingChannels from '../know-how/commands/mixing-channels.md' with {
  type: 'text',
}
import mixingCompressor from '../know-how/commands/mixing-compressor.md' with {
  type: 'text',
}
import mixingEq from '../know-how/commands/mixing-eq.md' with { type: 'text' }
import mixingFx from '../know-how/commands/mixing-fx.md' with { type: 'text' }
import mixingGate from '../know-how/commands/mixing-gate.md' with {
  type: 'text',
}
import mixingInput from '../know-how/commands/mixing-input.md' with {
  type: 'text',
}
import mixingMain from '../know-how/commands/mixing-main.md' with {
  type: 'text',
}
import mixingReference from '../know-how/commands/mixing-reference.md' with {
  type: 'text',
}
import mixingSends from '../know-how/commands/mixing-sends.md' with {
  type: 'text',
}
import obsSync from '../know-how/commands/obs-sync.md' with { type: 'text' }
import oscConnect from '../know-how/commands/osc-connect.md' with {
  type: 'text',
}
import oscDisconnect from '../know-how/commands/osc-disconnect.md' with {
  type: 'text',
}
import oscExport from '../know-how/commands/osc-export.md' with { type: 'text' }
import oscGet from '../know-how/commands/osc-get.md' with { type: 'text' }
import oscImport from '../know-how/commands/osc-import.md' with { type: 'text' }
import oscMemory from '../know-how/commands/osc-memory.md' with { type: 'text' }
import oscMeters from '../know-how/commands/osc-meters.md' with { type: 'text' }
import oscMultitrack from '../know-how/commands/osc-multitrack.md' with {
  type: 'text',
}
import oscParams from '../know-how/commands/osc-params.md' with { type: 'text' }
import oscRecord from '../know-how/commands/osc-record.md' with { type: 'text' }
import oscSet from '../know-how/commands/osc-set.md' with { type: 'text' }
import oscSnapshot from '../know-how/commands/osc-snapshot.md' with {
  type: 'text',
}
import oscStatus from '../know-how/commands/osc-status.md' with { type: 'text' }
import oscUndo from '../know-how/commands/osc-undo.md' with { type: 'text' }
import questionUi from '../know-how/commands/question-ui.md' with {
  type: 'text',
}
import roomMeasure from '../know-how/commands/room-measure.md' with {
  type: 'text',
}
import virtualMixer from '../know-how/commands/virtual-mixer.md' with {
  type: 'text',
}
import instructions from '../know-how/instructions.md' with { type: 'text' }

/**
 * The server's instructions: how an agent mixes in Church Hub (AI Mixing's
 * plugin CLAUDE.md), with the address its pages open at in a browser on this
 * computer (`{{app}}`): the desktop window's own opens in none.
 */
export const knowHowInstructions = (): string =>
  instructions.replaceAll('{{app}}', `http://localhost:${getServerPort()}`)

/** The commands of mixing know-how (AI Mixing's plugin/commands, and Church Hub's own), as MCP prompts. Imported as text so the compiled sidecar carries them. */
export const KNOW_HOW_PROMPTS = Object.entries({
  'analyze-python': analyzePython,
  'host-fx': hostFx,
  'mixing-analyze': mixingAnalyze,
  'mixing-busses': mixingBusses,
  'mixing-channels': mixingChannels,
  'mixing-compressor': mixingCompressor,
  'mixing-eq': mixingEq,
  'mixing-fx': mixingFx,
  'mixing-gate': mixingGate,
  'mixing-input': mixingInput,
  'mixing-main': mixingMain,
  'mixing-reference': mixingReference,
  'mixing-sends': mixingSends,
  'obs-sync': obsSync,
  'osc-connect': oscConnect,
  'osc-disconnect': oscDisconnect,
  'osc-export': oscExport,
  'osc-get': oscGet,
  'osc-import': oscImport,
  'osc-memory': oscMemory,
  'osc-meters': oscMeters,
  'osc-multitrack': oscMultitrack,
  'osc-params': oscParams,
  'osc-record': oscRecord,
  'osc-set': oscSet,
  'osc-snapshot': oscSnapshot,
  'osc-status': oscStatus,
  'osc-undo': oscUndo,
  'question-ui': questionUi,
  'room-measure': roomMeasure,
  'virtual-mixer': virtualMixer,
}).map(([name, markdown]) => parseCommand(name, markdown))
