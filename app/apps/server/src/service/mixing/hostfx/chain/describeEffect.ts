import { findBuiltInEffect } from '../effects/builtInEffect'
import { paramText } from '../effects/paramText'
import { round } from '../effects/round'
import type { EngineEffectStatus } from '../engine/statusTypes'
import { describeHosted } from '../plugins/describeHosted'
import { isPluginId } from '../plugins/isPluginId'
import type { ChainEffect } from '../types'

const ms = (samples: number, sampleRate: number) =>
  round((samples / sampleRate) * 1000)

/**
 * One effect of a chain as an agent or a page reads it: a built-in one's
 * parameters (a choice by name); an installed plug-in's vendor, format and
 * state with its real-time check (`off`: plug-ins are off on this computer,
 * so the engine skips it); and, while the engine runs it, its meters, CPU and
 * latency.
 */
export function describeEffect(
  effect: ChainEffect,
  live: EngineEffectStatus | undefined,
  sampleRate: number,
  skipped = false,
) {
  const common = {
    id: effect.id,
    effect: effect.effect,
    bypass: effect.bypass,
    meters: Object.fromEntries(
      Object.entries(live?.meters ?? {}).map(([id, v]) => [id, round(v, 1)]),
    ),
    cpu: { average: round(live?.cpu ?? 0), peak: round(live?.cpuPeak ?? 0) },
    latencyMs: ms(live?.latency ?? 0, sampleRate),
  }
  if (isPluginId(effect.effect)) {
    const hosted = live?.hosted
    return {
      ...common,
      name: hosted?.name ?? effect.effect,
      installed: true as const,
      ...(hosted && { vendor: hosted.vendor }),
      format: hosted?.format ?? effect.effect.split(':')[0],
      plugin: live?.notInstalled
        ? {
            state: 'not installed',
            message: 'Not found by a scan yet: host_fx_plugins rescan.',
          }
        : skipped
          ? {
              state: 'off',
              message:
                'Installed plug-ins are off on this computer: the engine skips it, the rest of the chain runs. An administrator turns them on (host_fx_settings pluginsAllowed).',
            }
          : live
            ? describeHosted(hosted, sampleRate)
            : null,
    }
  }
  const builtIn = findBuiltInEffect(effect.effect)
  const params: Record<string, number | string> = {}
  for (const param of builtIn?.params.filter((p) => !p.meter) ?? []) {
    params[param.id] = paramText(
      param,
      effect.params[param.id] ?? param.default,
    )
  }
  return { ...common, name: builtIn?.name ?? effect.effect, params }
}
