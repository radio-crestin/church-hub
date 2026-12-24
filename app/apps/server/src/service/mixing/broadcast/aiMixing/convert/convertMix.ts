import { convertInserts } from './convertInserts'
import { convertProfiles } from './convertProfiles'
import { convertRules } from './convertRules'
import { type PlanText, text } from '../../../planText/planText'
import {
  defaultBroadcastConfig,
  MAX_CHANNELS,
  MAX_FX,
  MAX_GROUPS,
} from '../../defaults'
import type { Bus, Output, Strip } from '../../types'
import type { AiMixingBroadcast, AiMixingBus } from '../files/aiMixingSchema'
import type { ConvertedMix } from '../types'

/** The names given so far with this one: a second "Vocal" becomes "Vocal 2", since the mix finds a channel by its name. */
function freeName(name: string, fallback: string, taken: Set<string>): string {
  const base = name.trim() || fallback
  let free = base
  for (let n = 2; taken.has(free); n++) free = `${base} ${n}`
  taken.add(free)
  return free
}

/**
 * AI Mixing's mix as Church Hub's: the same mixer, so its values come as they are. Church Hub's own rules decide what
 * can't (an installed plug-in, a second channel of the same name), and each such thing is said in `left`. Where the
 * mix goes stays this computer's (`output`): only the backup's inputs come.
 */
export function convertMix(
  mix: AiMixingBroadcast,
  output: Output,
): ConvertedMix {
  const fresh = defaultBroadcastConfig()
  const left: PlanText[] = []
  const from = {
    groups: mix.groups?.length ? mix.groups : fresh.groups,
    master: mix.master ?? fresh.master,
  }
  const groupName = (g: AiMixingBus, i: number) =>
    g.name.trim() || `Group ${i + 1}`
  const groupNames = from.groups.slice(0, MAX_GROUPS).map(groupName)

  const bus = (source: AiMixingBus, name: string): Bus => {
    const chain = convertInserts(name, source.inserts, groupNames, true)
    left.push(...chain.left)
    return { name, faderDb: source.faderDb, inserts: chain.inserts }
  }

  const names = new Set<string>()
  const channels = mix.channels.slice(0, MAX_CHANNELS).map((c, i): Strip => {
    const name = freeName(c.name, `${i + 1}`, names)
    if (name !== c.name) {
      left.push(
        text('aiMixing.left.renamed', { from: c.name || '—', to: name }),
      )
    }
    const chain = convertInserts(name, c.inserts, groupNames)
    left.push(...chain.left)
    const strip = {
      ...c.strip,
      group: Math.min(c.strip.group, groupNames.length - 1),
    }
    return {
      name,
      source: Math.max(c.source, 1),
      follow: c.follow,
      strip,
      inserts: chain.inserts,
    }
  })
  const parts = {
    channels,
    groups: from.groups
      .slice(0, MAX_GROUPS)
      .map((g, i) => bus(g, groupName(g, i))),
    fx: mix.fx
      .slice(0, MAX_FX)
      .map((f, i) => bus(f, f.name.trim() || `FX ${i + 1}`)),
    master: bus(from.master, from.master.name.trim() || 'Master'),
  }
  const { profiles, left: profilesLeft } = convertProfiles(mix.profiles, parts)
  const known = (list: string[]) => list.filter((name) => names.has(name))
  const { speech, team, room } = mix.detect
  return {
    config: {
      ...parts,
      targetLufs: mix.targetLufs ?? fresh.targetLufs,
      detect: {
        ...mix.detect,
        speech: known(speech),
        team: known(team),
        room: known(room),
      },
      profiles,
      rules: convertRules(mix.rules, profiles),
      output: { ...output, backup: mix.output.backup.slice(0, 2) },
    },
    left: [...left, ...profilesLeft],
  }
}
