import type { TFunction } from 'i18next'

import type { MixerTraits } from '../../types'

/** One meter of the console's other meters: its label as the server sends it (`in/01`, `out/lr`). */
export interface ConsoleMeterDef {
  id: string
  /** Under the meter: a number or a short name. */
  label: string
  stereo?: boolean
  /** The automixer's gain: a reduction from the top, not a level. */
  reduction?: boolean
}

export interface ConsoleMeterGroup {
  /** Its title and line are `mixing:routingFx.meters.groups.<key>`. */
  key: string
  meters: ConsoleMeterDef[]
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const numbered = (count: number, id: (n: number) => string) =>
  Array.from({ length: count }, (_, i) => ({
    id: id(i + 1),
    label: String(i + 1),
  }))

/**
 * The X Air's other meters (/meters/2, 3, 5, 7, 8) in groups, in signal order:
 * what comes in, the effects, what goes out, then the DCAs and the automixer.
 */
export function consoleMeterGroups(
  traits: MixerTraits,
  t: TFunction<'mixing'>,
): ConsoleMeterGroup[] {
  const m = (key: string, options?: Record<string, unknown>) =>
    t(`routingFx.meters.labels.${key}`, options)
  const effects = {
    key: 'effects',
    meters: Array.from({ length: traits.effects }, (_, i) => i + 1).flatMap(
      (n) => [
        { id: `fx/${n}/in`, label: m('fxIn', { n }), stereo: true },
        { id: `fx/${n}/out`, label: m('fxOut', { n }), stereo: true },
      ],
    ),
  }
  // A WING measures its effects and DCAs beside its strips.
  if (traits.family === 'wing') {
    return [effects, { key: 'dca', meters: numbered(16, (n) => `dca/${n}`) }]
  }
  return [
    {
      key: 'inputs',
      meters: [
        ...numbered(16, (n) => `in/${pad2(n)}`),
        { id: 'in/aux', label: m('aux'), stereo: true },
      ],
    },
    { key: 'usbIn', meters: numbered(18, (n) => `usbin/${pad2(n)}`) },
    effects,
    {
      key: 'outputs',
      meters: [
        ...[1, 2, 3, 4, 5, 6].map((n) => ({
          id: `out/aux/${n}`,
          label: m('auxOut', { n }),
        })),
        { id: 'out/lr', label: m('main'), stereo: true },
        { id: 'out/phones', label: m('phones'), stereo: true },
      ],
    },
    { key: 'ultranet', meters: numbered(16, (n) => `out/p16/${pad2(n)}`) },
    { key: 'usbOut', meters: numbered(18, (n) => `out/usb/${pad2(n)}`) },
    {
      key: 'dca',
      meters: [1, 2, 3, 4].map((n) => ({
        id: `dca/${n}`,
        label: m('dca', { n }),
      })),
    },
    {
      key: 'automix',
      meters: numbered(16, (n) => `automix/${pad2(n)}`).map((meter) => ({
        ...meter,
        reduction: true,
      })),
    },
  ]
}
