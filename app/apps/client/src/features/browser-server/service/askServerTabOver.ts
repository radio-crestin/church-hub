import { answerHere, setServerTabAsker } from './serverTab'
import type { TabChannel } from './tabChannel'

/** A tab asking the server's tab to do something gives up past this. */
const ASK_MS = 10_000

/**
 * Lets this tab ask the tab running the server (askServerTab) over their
 * channel, and answer when it runs the server itself (`leads`).
 */
export function askServerTabOver(
  channel: TabChannel,
  tab: string,
  leads: () => boolean,
): void {
  let asked = 0
  const answers = new Map<
    number,
    (answer: { value?: unknown; error?: string }) => void
  >()
  setServerTabAsker((kind) => {
    if (leads()) return answerHere(kind)
    const id = ++asked
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        answers.delete(id)
        fail(new Error(`No tab answered ${kind}`))
      }, ASK_MS)
      answers.set(id, ({ value, error }) => {
        clearTimeout(timer)
        if (error) fail(new Error(error))
        else done(value)
      })
      channel.post({ type: 'ask', tab, id, kind })
    })
  })
  channel.on('ask', ({ tab: from, id, kind }) => {
    if (!leads()) return
    answerHere(kind).then(
      (value) => channel.post({ type: 'answer', tab: from, id, value }),
      (error) =>
        channel.post({ type: 'answer', tab: from, id, error: String(error) }),
    )
  })
  channel.on('answer', ({ tab: to, id, value, error }) => {
    if (to !== tab) return
    answers.get(id)?.({ value, error })
    answers.delete(id)
  })
}
