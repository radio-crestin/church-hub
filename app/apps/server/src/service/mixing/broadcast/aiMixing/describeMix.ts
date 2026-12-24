import type { BroadcastConfig, Bus, Strip } from '../types'

const part = ({ name, inserts }: Bus | Strip) => ({
  name,
  effects: inserts.map((i) => i.effect),
})

/** A mix in short, for a person to recognise before it is imported or replaced: its strips by name with their effects. */
export function describeMix(config: BroadcastConfig) {
  const { channels, groups, fx, master, profiles, rules, detect } = config
  return {
    channels: channels.map((c) => ({ ...part(c), source: c.source })),
    groups: groups.map(part),
    fx: fx.map(part),
    master: part(master),
    profiles: profiles.map((p) => p.name),
    rules: Object.keys(rules.scenes).length + Object.keys(rules.modes).length,
    listening: detect.enabled,
    targetLufs: config.targetLufs,
  }
}
