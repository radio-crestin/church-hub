import consoleSetup from './builtin/console-setup.md' with { type: 'text' }
import lineCheck from './builtin/line-check.md' with { type: 'text' }
import phoneLineCheck from './builtin/phone-line-check.md' with { type: 'text' }
import ringOut from './builtin/ring-out.md' with { type: 'text' }
import roomMeasurement from './builtin/room-measurement.md' with {
  type: 'text',
}
import stageInputs from './builtin/stage-inputs.md' with { type: 'text' }
import vocalBlend from './builtin/vocal-blend.md' with { type: 'text' }

/** The playbooks Church Hub ships, by id; embedded in the compiled sidecar. */
export const BUILTIN_PLAYBOOKS: ReadonlyMap<string, string> = new Map([
  ['console-setup', consoleSetup],
  ['line-check', lineCheck],
  ['phone-line-check', phoneLineCheck],
  ['ring-out', ringOut],
  ['room-measurement', roomMeasurement],
  ['stage-inputs', stageInputs],
  ['vocal-blend', vocalBlend],
])
