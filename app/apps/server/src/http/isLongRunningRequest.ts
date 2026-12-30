/**
 * Requests whose answer legitimately waits on long work the user is
 * waiting for (a backup, a restore, a database import or export, a cloud
 * sync, a big import or download, revoking devices: the sync service
 * rewrites the whole library under a new path, an agent's tool that waits
 * for a person): Bun closes a connection that sends nothing for its
 * `idleTimeout` (10 s), so these get no idle limit. Cut off, a revoke failed
 * twice over: the browser sends a DELETE again when its connection closes
 * unanswered, and the second one found the device already revoked. Work
 * that can finish on its own (publishing a share or a category) runs in the
 * background instead and answers at once (createJobRunner).
 */
const LONG_RUNNING: Array<[method: string, path: RegExp]> = [
  ['POST', /^\/api\/sync\/now$/],
  ['POST', /^\/api\/sync\/cloud$/],
  ['DELETE', /^\/api\/sync\/cloud$/],
  ['DELETE', /^\/api\/sync\/cloud\/devices\/[A-Za-z0-9_-]{1,64}$/],
  ['POST', /^\/api\/sync\/cloud\/owner\/reset$/],
  ['POST', /^\/api\/backup\/(now|restore|inspect|local\/now|local\/restore)$/],
  ['POST', /^\/api\/backup\/cloud\/backups$/],
  ['POST', /^\/api\/backup\/cloud\/backups\/[A-Za-z0-9_-]+\/restore$/],
  [
    'POST',
    /^\/api\/database\/(export|import|factory-reset|rebuild-search-indexes)$/,
  ],
  ['POST', /^\/api\/songs\/(batch|search\/rebuild|discovery\/match)$/],
  ['DELETE', /^\/api\/songs\/bulk$/],
  ['DELETE', /^\/api\/categories\/(\d+|uncategorized)$/],
  ['GET', /^\/api\/music\/song-suggestions$/],
  ['POST', /^\/api\/bible\/translations$/],
  ['DELETE', /^\/api\/bible\/translations\/\d+$/],
  ['POST', /^\/api\/convert\/ppt-to-pptx$/],
  ['GET', /^\/api\/songs\/export$/],
  // Done in short turns: while heavy jobs run on a slow computer, they may
  // take over ten seconds, and come late rather than fail.
  ['GET', /^\/api\/(songs|bible)\/search$/],
  // Right after a start they wait for the index of the library's songs (over
  // ten seconds with a large library on a busy computer).
  ['GET', /^\/api\/songs\/\d+\/(similar|same-theme)$/],
  ['POST', /^\/api\/songs\/discovery\/match$/],
  ['GET', /^\/api\/song-sources\/export$/],
  ['GET', /^\/api\/song-sources\/[\w-]+\/archive$/],
  ['DELETE', /^\/api\/song-sources\/(shares|publications)\/\d+$/],
  // A whole scene is read, written or compared: seconds each on a mixer with
  // thousands of settings (a WING has about 4,300 groups of them), more when
  // the computer is busy.
  [
    'POST',
    /^\/api\/mixing\/(connect|disconnect|scenes|console-snapshots|console-initialise|consoles|mixers|changes)(\/|$)/,
  ],
  ['GET', /^\/api\/mixing\/scenes\//],
  // A tool may wait for the person at the mic (minutes), sweep each speaker, or
  // listen to a whole recording.
  ['POST', /^\/api\/mixing\/tools\//],
  ['POST', /^\/api\/mixing\/mcp$/],
  // A MIDI file is rendered and its verses timed before it plays or shows.
  ['GET', /^\/api\/songs\/\d+\/music$/],
  ['GET', /^\/api\/music\/files\/\d+\/timing$/],
  ['POST', /^\/api\/music\/files\/\d+\/timing\/play$/],
  ['POST', /^\/api\/music\/song-show\/show$/],
  ['POST', /^\/api\/schedules\/\d+\/run$/],
  ['POST', /^\/api\/schedules\/\d+\/items\/\d+\/midi\/play$/],
  ['PUT', /^\/api\/schedules\/\d+\/items\/\d+\/midi\/song-music$/],
  // A few megabytes, over a church's slow internet.
  ['POST', /^\/api\/media\/theme-backgrounds\/[a-z-]+\/download$/],
  // A start waits for YouTube, OBS or a camera's first picture; a stop for
  // OBS to end and FFmpeg to finish its files (10 s).
  ['POST', /^\/api\/livestream\/obs\/stream\/(start|stop)$/],
  // An OBS still trying Church Hub ends its stream before it takes settings.
  ['POST', /^\/api\/livestream\/source\/obs\/(use-church-hub|restore)$/],
  // Windows' firewall rules are read through PowerShell, which a slow PC
  // answers in up to 15 s (service/lan-access/isFirewallBlocking).
  ['GET', /^\/api\/network\/lan-access$/],
  ['POST', /^\/api\/network\/lan-access$/],
  // An open phone test-signal page's live stream.
  ['GET', /^\/api\/mixing\/signal\/[0-9a-f]{24}\/events$/],
]

export function isLongRunningRequest(req: Request): boolean {
  const { pathname } = new URL(req.url)
  return LONG_RUNNING.some(
    ([method, path]) => req.method === method && path.test(pathname),
  )
}
