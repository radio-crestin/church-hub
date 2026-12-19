import { compact } from './compact'
import { pluginSummary } from './pluginSummary'
import type { PluginDescription } from './types'
import { SAME, words } from '../effects/words'

/** Words that say what kind of effect, not which product: a plug-in called "TAL-Reverb" isn't named by "reverb". */
const GENERIC = new Set([
  ...Object.keys(SAME),
  ...Object.values(SAME),
  'reverb',
  'delay',
  'dynamics',
  'color',
  'colour',
  'modulation',
  'utility',
  'other',
  'plate',
  'hall',
  'room',
  'chamber',
  'spring',
  'tape',
  'compressor',
  'limiter',
  'equalizer',
  'gate',
  'chorus',
  'flanger',
  'phaser',
  'saturator',
  'vocal',
  'drum',
  'bass',
  'guitar',
  'piano',
  'lead',
  'stereo',
  'mono',
  'mastering',
  'master',
  'plugin',
  'plugins',
  'effect',
  'effects',
  'audio',
  'free',
])

export interface PluginSuggestion extends ReturnType<typeof pluginSummary> {
  /** What of the request it matched: its name, vendor, kind or features. */
  matched: string[]
  score: number
}

/**
 * Installed effects for a request, best first. A plug-in or vendor named in
 * it ("valhalla", "Pro-Q") outranks any built-in effect; otherwise kind and
 * features count about as much as a built-in effect's name.
 */
export function findPlugins(
  plugins: PluginDescription[],
  request: string,
  limit = 3,
): PluginSuggestion[] {
  const tokens = request
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3)
  const whole = compact(request)
  const wanted = new Set(words(request))
  return plugins
    .filter((p) => p.effect)
    .map((plugin) => {
      const name = compact(plugin.name)
      const vendor = compact(plugin.vendor)
      const matched: string[] = []
      let score = 0
      if (name.length >= 4 && whole.includes(name)) {
        score += 100
        matched.push(plugin.name)
      } else {
        const nameHits = tokens.filter((t) => name.includes(t))
        const specific = nameHits.filter(
          (t) => t.length >= 4 && !GENERIC.has(t),
        )
        if (specific.length) {
          score += 50 + 10 * (specific.length - 1)
          matched.push(plugin.name)
        } else if (nameHits.length) {
          score += 4 * nameHits.length
          matched.push(...nameHits)
        }
      }
      const vendorNamed =
        vendor.length >= 3 &&
        (whole.includes(vendor) ||
          tokens.some(
            (t) => t.length >= 4 && !GENERIC.has(t) && vendor.includes(t),
          ))
      if (vendorNamed) {
        score += 30
        matched.push(plugin.vendor)
      }
      const kind = [
        ...new Set(words(`${plugin.category} ${plugin.features.join(' ')}`)),
      ].filter((w) => wanted.has(w))
      score += 3 * kind.length
      matched.push(...kind)
      return { ...pluginSummary(plugin), matched: [...new Set(matched)], score }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit)
}
