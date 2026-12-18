const UNSUPPORTED: Array<[RegExp, string]> = [
  [
    /\.song$/i,
    "Studio One songs can't be read directly: in Studio One use Song › Export Stems (from the song start), then import that folder.",
  ],
  [
    /\.logicx$/i,
    "Logic projects can't be read directly: in Logic use File › Export › All Tracks as Audio Files, then import that folder.",
  ],
  [
    /\.(ptx|ptf|pts)$/i,
    'Pro Tools sessions are a closed format: bounce or export each track (from the session start) to WAV, then import that folder.',
  ],
  [
    /\.(cpr|npr)$/i,
    "Cubase projects can't be read directly: use File › Export › Audio Mixdown with Channel Batch Export, then import that folder.",
  ],
]

/** Why a file can't be imported (a closed format, a package) and what to do instead, or null when it can. */
export function unsupportedReason(target: string): string | null {
  return (
    UNSUPPORTED.find(([re]) => re.test(target.replace(/[\\/]+$/, '')))?.[1] ??
    null
  )
}
