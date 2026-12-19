import type { ConsolePlan } from './types'

/** Who is where and what each part of the console is for, without the per-band detail. */
export function summarizePlan(plan: ConsolePlan) {
  return {
    model: plan.model,
    channels: plan.channels.map((c) => ({
      channel: c.channel,
      name: c.name,
      role: c.role,
      ...(c.fromChannel !== c.channel && { from: c.fromChannel }),
      ...(c.performer && { performer: c.performer }),
      ...(c.linked && { linked: true }),
      ...(c.hpf.on && { hpf: c.hpf.hz }),
      ...(c.gate && { gate: `${c.gate.mode} at ${c.gate.thrDb} dB` }),
      ...(c.comp && { comp: `${c.comp.ratio}:1 at ${c.comp.thrDb} dB` }),
      ...(c.subgroup && { subgroup: c.subgroup }),
      ...(c.kept && { kept: c.kept }),
      ...(!c.toMain && !c.subgroup && { toMain: false }),
    })),
    freedChannels: plan.freedChannels,
    buses: plan.buses.map((b) => ({
      bus: b.bus,
      name: b.name,
      kind: b.kind,
      tap: b.tap,
      ...(b.stereo && { stereo: true }),
      ...(b.performer && { performer: b.performer }),
      ...(b.monitor && { monitor: b.monitor }),
      ...(b.existing && { existing: true }),
    })),
    fx: plan.fx.map((f) => ({
      slot: f.slot,
      type: f.type,
      name: f.name,
      use: f.use,
      ...(f.feeds && { feeds: f.feeds }),
      ...(f.fedBy && { fedBy: f.fedBy }),
      ...(f.fallback && { fallback: true }),
      ...(f.returns.length && { returns: f.returns }),
      ...(f.insertedOn && { insertedOn: f.insertedOn }),
    })),
    /** Whole, without the reasons: `routing` and `effect` are host_fx_routing_apply's and host_fx_add's arguments. */
    hostFx: (plan.hostFx ?? []).map(({ why: _why, ...h }) => h),
    ...(plan.houseBuses && { houseBuses: plan.houseBuses }),
    dcas: plan.dcas.map((g) => ({
      number: g.number,
      name: g.name,
      members: g.members,
    })),
    muteGroups: plan.muteGroups.map((g) => ({
      number: g.number,
      name: g.name,
      members: g.members,
    })),
    limiters: {
      house: plan.outputs.limiters.map(
        (l) => `${l.strip} "${l.name}" ${l.ratio}:1 at ${l.thrDb} dB`,
      ),
      monitors: plan.outputs.monitorLimiters,
    },
    matrices: plan.outputs.matrices.map((m) => ({
      matrix: m.matrix,
      name: m.name,
      kind: m.kind,
    })),
    kept: [...plan.kept, ...plan.outputs.kept],
    ...(plan.performers?.length && { performers: plan.performers }),
  }
}
