/**
 * What 1, 10 and 30 devices cost the church PC over WebRTC: for each kind
 * (listeners hearing a language as released pages do, or as ADPCM;
 * text-only listeners; phones over the remote-access tunnel) it starts the PC side (pcSide.ts) and the devices
 * (clients.ts) as separate processes, then reads the PC process's CPU time
 * and memory while every device is in. Prints a Markdown table.
 *
 *   bun scripts/webrtc-load/run.ts [kinds=listener,adpcm,text,phone] [counts=1,10,30] [seconds=15]
 *
 * CPU is read from 8 s after the devices start (all are in by then) until
 * they report, so `seconds` must be over 8. CPU is of one core.
 */
import { execFileSync, spawn } from 'node:child_process'

const kinds = (process.argv[2] ?? 'listener,adpcm,text,phone').split(',')
const counts = (process.argv[3] ?? '1,10,30').split(',').map(Number)
const seconds = Number(process.argv[4] ?? 15)
const here = import.meta.dir
const print = (line: string) => process.stdout.write(`${line}\n`)

/** The process's CPU seconds so far and its resident memory in MiB. */
function usage(pid: number) {
  const [time = '0:0', rss = '0'] = execFileSync(
    'ps',
    ['-o', 'time=,rss=', '-p', String(pid)],
    { encoding: 'utf8', timeout: 5000 },
  )
    .trim()
    .split(/\s+/)
  const cpu = time
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0)
  return { cpu, rssMiB: Number(rss) / 1024 }
}

function waitForLine(child: ReturnType<typeof spawn>, match: RegExp) {
  return new Promise<string>((resolve, reject) => {
    let out = ''
    child.stdout?.on('data', (chunk: Buffer) => {
      out += chunk
      const line = out.split('\n').find((l) => match.test(l))
      if (line) resolve(line)
    })
    child.on('exit', (code) => reject(new Error(`exited ${code}: ${out}`)))
  })
}

async function measure(kind: string, count: number, port: number) {
  const pc = spawn('bun', [`${here}/pcSide.ts`, String(port)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await waitForLine(pc, /pc-ready/)
  const idle = usage(pc.pid as number)
  const clients = spawn(
    'bun',
    [
      `${here}/clients.ts`,
      `http://127.0.0.1:${port}`,
      kind,
      String(count),
      String(seconds),
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  )
  // Steady state: from once every device is in until the clients report.
  let start = { at: 0, ...idle }
  const resultLine = waitForLine(clients, /^\{/)
  const settle = setTimeout(() => {
    start = { at: performance.now(), ...usage(pc.pid as number) }
  }, 8000)
  const result = JSON.parse(await resultLine)
  clearTimeout(settle)
  const end = { at: performance.now(), ...usage(pc.pid as number) }
  pc.kill()
  const cpuPercent = start.at
    ? (100 * (end.cpu - start.cpu)) / ((end.at - start.at) / 1000)
    : Number.NaN
  return {
    kind,
    count,
    ...result,
    cpuPercent: cpuPercent.toFixed(1),
    rssMiB: end.rssMiB.toFixed(0),
    rssIdleMiB: idle.rssMiB.toFixed(0),
    uploadKbps: Math.round((result.bytesPerSecond * 8) / 1000),
  }
}

print(
  '| devices | kind | connected | connect p50 / max (ms) | PC CPU | PC memory (idle → loaded) | PC upload (payload) |',
)
print('|---|---|---|---|---|---|---|')
let port = 47_310
for (const kind of kinds) {
  for (const count of counts) {
    const r = await measure(kind, count, port++)
    print(
      `| ${r.count} | ${r.kind} | ${r.connected} | ${r.connectMsP50} / ${r.connectMsMax} | ${r.cpuPercent}% | ${r.rssIdleMiB} → ${r.rssMiB} MiB | ${r.uploadKbps} kbit/s |`,
    )
  }
}
