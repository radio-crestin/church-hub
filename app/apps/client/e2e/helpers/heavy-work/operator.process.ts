/**
 * The projector's operator, as a process of its own so that the test's own
 * work never delays it: presses next, previous, hide and show four times a
 * second whatever happens, listens as a projector does, and searches a song
 * or saves a setting beside each press. Every time counts from when the press
 * was due. Started by startOperator; prints its OperatorReport once told to
 * stop.
 */
import type { OperatorReport } from './types'

const EVERY_MS = 250
/** After "stop", the longest an answer is waited for. */
const LAST_ANSWERS_MS = 60_000

const { OPERATOR_URL, OPERATOR_COOKIE, OPERATOR_SONG } = process.env as Record<
  string,
  string
>
const headers = {
  cookie: OPERATOR_COOKIE as string,
  'content-type': 'application/json',
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const report: Omit<OperatorReport, 'held'> = {
  slides: [],
  reads: [],
  saves: [],
  failed: [],
}
/** The presses the projector has not shown yet, in order. */
const toShow: OperatorReport['slides'] = []
let unanswered = 0

async function ask(
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  unanswered++
  try {
    const answer = await fetch(`${OPERATOR_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await answer.text()
    if (!answer.ok) report.failed.push(`${path}: ${answer.status} ${text}`)
    return JSON.parse(text)
  } catch (error) {
    report.failed.push(`${path}: ${error}`)
    return null
  } finally {
    unanswered--
  }
}

// Bun's WebSocket takes headers; the types are the browser's.
const projector = new WebSocket(`${OPERATOR_URL?.replace('http', 'ws')}/ws`, {
  headers,
} as unknown as string[])
let listening = false
projector.onmessage = ({ data }) => {
  if (!String(data).startsWith('{"type":"presentation_state"')) return
  listening = true
  const press = toShow.shift()
  if (press) press.shownMs = Date.now() - press.due
}
while (!listening) await sleep(5)

const slideOf = (answer: unknown) =>
  (
    answer as {
      data?: {
        temporaryContent?: { data?: { currentSlideIndex?: number } }
      }
    } | null
  )?.data?.temporaryContent?.data?.currentSlideIndex

await ask('POST', '/api/presentation/temporary-song', {
  songId: Number(OPERATOR_SONG),
  slideIndex: 0,
})
// What the first show still sends goes by before the presses are timed.
await sleep(300)
toShow.length = 0

/** Each press, and the slide on the projector after it. */
const CYCLE = [
  ['next', 1],
  ['next', 2],
  ['prev', 1],
  ['next', 2],
  ['prev', 1],
  ['prev', 0],
  ['hide', 0],
  ['show', 0],
] as const

/** Never the same twice, as the app's: the server takes the second for a repeat. */
let lastTimestamp = 0
const uniqueTimestamp = () => {
  lastTimestamp = Math.max(Date.now(), lastTimestamp + 1)
  return lastTimestamp
}

async function press(count: number, due: number): Promise<void> {
  const [kind, slide] = CYCLE[count % CYCLE.length] as (typeof CYCLE)[number]
  const pressed = { kind, due, answeredMs: -1, shownMs: -1 }
  report.slides.push(pressed)
  toShow.push(pressed)
  const answer =
    kind === 'hide'
      ? await ask('POST', '/api/presentation/clear')
      : kind === 'show'
        ? await ask('POST', '/api/presentation/show')
        : await ask('POST', '/api/presentation/navigate-temporary', {
            direction: kind,
            requestTimestamp: uniqueTimestamp(),
          })
  pressed.answeredMs = Date.now() - due
  if (slideOf(answer) !== slide) {
    report.failed.push(`${kind}: slide ${slideOf(answer)}, not ${slide}`)
  }
}

async function timed(into: number[], due: number, answer: Promise<unknown>) {
  await answer
  into.push(Date.now() - due)
}

let stopped = false
process.stdin.once('data', () => {
  stopped = true
})
process.stdout.write('ready\n')

let due = Date.now()
/** One press at a time, as the app's own buttons: the next goes out once this is answered. */
let pressed = Promise.resolve()
for (let count = 0; !stopped; count++) {
  due += EVERY_MS
  await sleep(Math.max(0, due - Date.now()))
  const pressedAt = due
  pressed = pressed.then(() => press(count, pressedAt))
  if (count % 2 === 0) {
    void timed(report.reads, due, ask('GET', '/api/songs/search?q=lumina'))
  } else {
    const setting = { key: 'e2e_operator', value: String(count) }
    void timed(
      report.saves,
      due,
      ask('POST', '/api/settings/app_settings', setting),
    )
  }
}

const deadline = Date.now() + LAST_ANSWERS_MS
await Promise.race([pressed, sleep(LAST_ANSWERS_MS)])
while (Date.now() < deadline && (unanswered > 0 || toShow.length > 0)) {
  await sleep(20)
}
process.stdout.write(`${JSON.stringify(report)}\n`, () => process.exit(0))
