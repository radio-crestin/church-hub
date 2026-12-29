import { physicalOption } from './physicalOption'
import type { OutputFamily, OutputOption } from './types'
import { xairAuxOuts } from './xairAuxOuts'
import type { MixerOutputRef } from '../types'

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/** Every mix and socket of a console family as shipped (its default routing), without reading it. */
export function outputCatalogue(
  family: OutputFamily,
  model?: string,
  deviceId?: string,
): OutputOption[] {
  const ref = (r: MixerOutputRef): MixerOutputRef => ({
    ...(deviceId && { deviceId }),
    ...r,
  })
  const mains: OutputOption[] = [
    { ref: ref({ kind: 'main-l' }), label: 'Main L', group: 'main' },
    { ref: ref({ kind: 'main-r' }), label: 'Main R', group: 'main' },
  ]
  const buses = (count: number): OutputOption[] =>
    range(count).map((n) => ({
      ref: ref({ kind: 'bus', number: n }),
      label: `Bus ${n}`,
      group: 'bus',
    }))
  const matrices = (count: number): OutputOption[] =>
    range(count).map((n) => ({
      ref: ref({ kind: 'matrix', number: n }),
      label: `Matrix ${n}`,
      group: 'matrix',
    }))
  if (family === 'x32') {
    return [
      ...mains,
      { ref: ref({ kind: 'main-c' }), label: 'Main C/mono', group: 'main' },
      ...buses(16),
      ...matrices(6),
      ...(['local', 'aux', 'p16'] as const).flatMap((port) =>
        range(port === 'aux' ? 6 : 16).map((n) =>
          physicalOption({ port, number: n }, null, deviceId),
        ),
      ),
    ]
  }
  if (family === 'wing') {
    return [
      ...mains,
      ...buses(16),
      ...matrices(8),
      ...(['local', 'aux'] as const).flatMap((port) =>
        range(8).map((n) =>
          physicalOption({ port, number: n }, null, deviceId),
        ),
      ),
    ]
  }
  return [
    ...mains,
    ...buses(6),
    physicalOption({ port: 'main', number: 1 }, { kind: 'main-l' }, deviceId),
    physicalOption({ port: 'main', number: 2 }, { kind: 'main-r' }, deviceId),
    ...range(xairAuxOuts(model)).map((n) =>
      physicalOption(
        { port: 'aux', number: n },
        { kind: 'bus', number: n },
        deviceId,
      ),
    ),
  ]
}
