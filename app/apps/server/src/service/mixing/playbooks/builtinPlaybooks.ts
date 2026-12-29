import consoleSetup from './builtin/console-setup.md' with { type: 'text' }
import fullMix from './builtin/full-mix.md' with { type: 'text' }
import lineCheck from './builtin/line-check.md' with { type: 'text' }
import mixReview from './builtin/mix-review.md' with { type: 'text' }
import phoneLineCheck from './builtin/phone-line-check.md' with { type: 'text' }
import powerUp from './builtin/power-up.md' with { type: 'text' }
import prepareSunday from './builtin/prepare-sunday.md' with { type: 'text' }
import ringOut from './builtin/ring-out.md' with { type: 'text' }
import roomMeasurement from './builtin/room-measurement.md' with {
  type: 'text',
}
import roomSetup from './builtin/room-setup.md' with { type: 'text' }
import runService from './builtin/run-service.md' with { type: 'text' }
import shutDown from './builtin/shut-down.md' with { type: 'text' }
import soundcheck from './builtin/soundcheck.md' with { type: 'text' }
import stageInputs from './builtin/stage-inputs.md' with { type: 'text' }
import vocalBlend from './builtin/vocal-blend.md' with { type: 'text' }

/**
 * The playbooks Church Hub ships, by id; embedded in the compiled sidecar.
 * The Sunday workflow comes first, in the order it is run.
 */
export const BUILTIN_PLAYBOOKS: ReadonlyMap<string, string> = new Map([
  ['room-setup', roomSetup],
  ['prepare-sunday', prepareSunday],
  ['power-up', powerUp],
  ['soundcheck', soundcheck],
  ['run-service', runService],
  ['shut-down', shutDown],
  ['console-setup', consoleSetup],
  ['line-check', lineCheck],
  ['phone-line-check', phoneLineCheck],
  ['ring-out', ringOut],
  ['room-measurement', roomMeasurement],
  ['stage-inputs', stageInputs],
  ['full-mix', fullMix],
  ['vocal-blend', vocalBlend],
  ['mix-review', mixReview],
])
