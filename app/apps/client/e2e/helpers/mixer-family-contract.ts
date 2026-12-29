import { createHash } from 'node:crypto'
import {
  describeAddress,
  getSceneSchema,
  type ParameterMetadata,
  soloSwitches,
  X32Driver,
  XairDriver,
} from '@church-hub/mixer-osc'

import {
  consoleLayout,
  stripAddresses,
  stripDefs,
} from '../../../server/src/service/mixing/console/consoleLayout'
import { mixParamOfAddress } from '../../../server/src/service/mixing/console/mixParamOfAddress'
import { mixScope } from '../../../server/src/service/mixing/console/mixScope'
import { mixParamAddress } from '../../../server/src/service/mixing/console/mixValueAddress'
import { setupOfParam } from '../../../server/src/service/mixing/console/setupOfParam'
import { routingAddresses } from '../../../server/src/service/mixing/routing/routingAddresses'

export type ContractFamily = 'x32' | 'xair'

type Wire = string | number

/** What a driver uses of its OSC client, answering with what was last sent. */
class RecordingClient {
  sent = new Map<string, string[]>()
  private held = new Map<string, Wire>()

  send(address: string, ...args: Wire[]): void {
    this.note(address, `${args.map((a) => typeof a).join()}:${args.join()}`)
    this.held.set(address, args[0] ?? '')
  }

  sendFloat(address: string, value: number): void {
    this.note(address, `float:${value.toFixed(6)}`)
    this.held.set(address, value)
  }

  request(address: string): Promise<{ address: string; args: Wire[] }> {
    return Promise.resolve({ address, args: [this.held.get(address) ?? 0] })
  }

  private note(address: string, message: string): void {
    this.sent.set(address, [...(this.sent.get(address) ?? []), message])
  }
}

/** Values across a parameter's range, both ends among them. */
function samples({ type }: ParameterMetadata): Wire[] {
  switch (type.kind) {
    case 'string':
      return ['Pastor']
    case 'enum':
      return [type.values[0], type.values.at(-1)] as string[]
    case 'int':
      return [type.min, type.max]
    case 'bitmap':
      return [0, 1, (1 << type.bits) - 1]
    case 'level':
      return [type.minDb, -30, 0, type.maxDb]
    default:
      return [type.min, (type.min + type.max) / 2, type.max]
  }
}

/** Each parameter's messages for its samples, and the values read back. */
async function wireLines(family: ContractFamily): Promise<string[]> {
  const driver = family === 'xair' ? new XairDriver() : new X32Driver()
  const client = new RecordingClient()
  Object.assign(driver, { client, connected: true })
  const writable = driver.listParameters().filter((p) => !p.readonly)
  const lines = await Promise.all(
    writable.map(async (meta) => {
      const read: string[] = []
      for (const value of samples(meta)) {
        try {
          const taken = await driver.setParameter(meta.address, value, {
            confirmed: true,
          })
          read.push(`${taken.value} (${taken.displayValue})`)
        } catch (error) {
          read.push(String(error))
        }
      }
      const sent = client.sent.get(meta.address) ?? []
      return `${meta.address} sent ${sent.join(' ')} read ${read.join(' ')}`
    }),
  )
  return lines
}

/** What a function answers, or the reason it refuses: both are part of the contract. */
function answer(run: () => unknown): string {
  try {
    return String(run())
  } catch (error) {
    return String(error)
  }
}

/** Everything Church Hub knows of a mixer family, as text lines by group. */
async function contractLines(
  family: ContractFamily,
): Promise<Record<string, string[]>> {
  const driver = family === 'xair' ? new XairDriver() : new X32Driver()
  const params = driver.listParameters()
  const schema = getSceneSchema(family)
  const layout = consoleLayout(family)
  return {
    parameters: params.map((p) => JSON.stringify(p)),
    wire: await wireLines(family),
    names: params.map(({ address }) => {
      const { target, param } = mixParamOfAddress(address)
      return [
        address,
        JSON.stringify(target),
        param,
        answer(() => mixParamAddress(family, target, param)),
        mixScope(address, family),
        answer(() => setupOfParam(target, param)),
        JSON.stringify(schema.locate(address)),
        JSON.stringify(describeAddress(address, schema)),
      ].join(' ')
    }),
    strips: [
      JSON.stringify([
        Object.entries(layout.counts).filter(([, count]) => count > 0),
        layout.sends,
        layout.fx,
        layout.headampId(1),
      ]),
      ...stripDefs(family).map((def) =>
        JSON.stringify([def, stripAddresses(def)]),
      ),
    ],
    solo: soloSwitches(family).map((sw) => JSON.stringify(sw)),
    routing: routingAddresses(family),
    meters: [
      ...driver.levelMeterAddresses,
      ...driver.consoleMeterAddresses,
      String(driver.hasRta),
    ],
  }
}

/** A family's contract, small enough to keep: how many lines each group has, and their hash. */
export async function mixerFamilyContract(
  family: ContractFamily,
): Promise<Record<string, { lines: number; sha256: string }>> {
  return Object.fromEntries(
    Object.entries(await contractLines(family)).map(([group, lines]) => [
      group,
      {
        lines: lines.length,
        sha256: createHash('sha256').update(lines.join('\n')).digest('hex'),
      },
    ]),
  )
}

// Run by the spec under Bun, as the server is: its modules find their files with Bun's import.meta.dir.
if (import.meta.main) {
  const family = process.argv[2] as ContractFamily
  process.stdout.write(JSON.stringify(await mixerFamilyContract(family)))
}
