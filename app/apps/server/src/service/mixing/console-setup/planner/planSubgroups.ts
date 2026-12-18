import type { BusPool } from './busPool'
import type { Draft } from './draft'
import type { BusPlan, ChannelPlan, InputRole } from '../types'

interface SubgroupSpec {
  name: string
  color: string
  stereo: boolean
  roles: InputRole[]
  /** Sources it takes to be worth a bus. */
  min: number
  comp: string
}

const SUBGROUPS: SubgroupSpec[] = [
  {
    name: 'Drums',
    color: 'RDi',
    stereo: true,
    roles: [
      'kick',
      'snare',
      'tom',
      'hihat',
      'overhead',
      'drum-room',
      'percussion',
    ],
    min: 3,
    comp: 'glue: 2:1, a slow attack keeps the transients',
  },
  {
    name: 'Lead Vox',
    color: 'CYi',
    stereo: false,
    roles: ['lead-vocal'],
    min: 1,
    comp: 'one fader and one compressor for every lead voice',
  },
  {
    name: 'BGV',
    color: 'BLi',
    stereo: true,
    roles: ['backing-vocal'],
    min: 2,
    comp: 'the backing vocals blend as one choir, under the lead',
  },
  {
    name: 'Instruments',
    color: 'GNi',
    stereo: true,
    roles: ['electric-guitar', 'acoustic-guitar', 'keys', 'piano'],
    min: 3,
    comp: 'one place to tuck the band under the vocals',
  },
]

/** A linked stereo pair is one source. */
const sourceCount = (channels: ChannelPlan[]) =>
  channels.filter(
    (c) => !channels.some((m) => m.linked && m.channel === c.channel - 1),
  ).length

/** X32 subgroups (drums, lead vocals, BGV, instruments) where buses are left; their channels reach the main mix through them. */
export function planSubgroups(
  draft: Draft,
  channels: ChannelPlan[],
  pool: BusPool,
): BusPlan[] {
  const buses: BusPlan[] = []
  let from = pool.nextPairStart()
  for (const spec of SUBGROUPS) {
    const members = channels.filter(
      (c) => spec.roles.includes(c.role) && !c.leaveRouting,
    )
    if (sourceCount(members) < spec.min) continue
    const bus = pool.free(spec.stereo, from)
    if (bus === undefined) {
      draft.warnings.push(
        `No bus left for a ${spec.name} subgroup: those channels go straight to the main mix (their DCA still groups them).`,
      )
      continue
    }
    from = bus
    // A compressor already on the bus stays: the glue is only suggested.
    const comp = (spec.stereo ? [bus, bus + 1] : [bus]).some(
      (b) => draft.now?.buses.find((x) => x.bus === b)?.compOn,
    )
    if (comp)
      draft.manualSteps.push(
        `Suggestion: bus ${bus} (the ${spec.name} subgroup) has a compressor on, kept as it is; the planner would use ${spec.comp}.`,
      )
    buses.push({
      bus,
      name: spec.name,
      kind: 'subgroup',
      stereo: spec.stereo,
      tap: 'GRP',
      color: spec.color,
      ...(comp && { keepComp: true }),
      why: `${spec.name} subgroup: ${spec.comp}; its channels leave the main mix and reach it through the bus`,
    })
    for (const c of members) c.subgroup = bus
  }
  return buses
}
