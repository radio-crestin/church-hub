import type { ConsoleDriver } from '@church-hub/mixer-osc'

import { leaseMeters } from './meterLease'

/** Keeps the strips' meters streaming for an agent's read, and waits for every bank of them: levels and reductions. */
export const leaseLevels = (driver: ConsoleDriver): Promise<void> =>
  leaseMeters(
    'levels',
    () =>
      driver.meterState.age < 1000 &&
      driver.levelMeterAddresses.every((address) =>
        driver.meterState.getBank(address),
      ),
  )
