import { type PlanText, text } from '../../planText/planText'

/** A closed format: its pattern, its key under `plan.import.unsupported`, and the same in English for agents. */
const UNSUPPORTED: Array<[RegExp, string, string]> = [
  [
    /\.song$/i,
    'studioOne',
    "Studio One songs can't be read directly: in Studio One use Song › Export Stems (from the song start), then import that folder.",
  ],
  [
    /\.logicx$/i,
    'logic',
    "Logic projects can't be read directly: in Logic use File › Export › All Tracks as Audio Files, then import that folder.",
  ],
  [
    /\.(ptx|ptf|pts)$/i,
    'proTools',
    'Pro Tools sessions are a closed format: bounce or export each track (from the session start) to WAV, then import that folder.',
  ],
  [
    /\.(cpr|npr)$/i,
    'cubase',
    "Cubase projects can't be read directly: use File › Export › Audio Mixdown with Channel Batch Export, then import that folder.",
  ],
]

/** Why a file can't be imported (a closed format, a package) and what to do instead, or null when it can. */
export function unsupportedReason(
  target: string,
): { text: PlanText; message: string } | null {
  const found = UNSUPPORTED.find(([re]) =>
    re.test(target.replace(/[\\/]+$/, '')),
  )
  return found
    ? { text: text(`import.unsupported.${found[1]}`), message: found[2] }
    : null
}
