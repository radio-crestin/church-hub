import { type PlanText, text } from '../planText/planText'
import { usbText } from '../planText/usbText'

/** The USB send (X Air, WING) or card block (X32) an address routes: USB 5, USB 17-24; undefined for other routing. */
function usbOf(address: string): number[] | undefined {
  const send = /^\/routing\/usb\/(\d\d)\/(?:src|pos|grp|in)$/.exec(address)
  if (send) return [Number(send[1])]
  const card = /^\/config\/routing\/CARD\/(\d+)-(\d+)$/.exec(address)
  return card ? [Number(card[1]), Number(card[2])] : undefined
}

/**
 * What a recording's plan leaves as it is because another holder keeps it, one note per holder: `USB 5, USB 6 stay
 * as the monitor on Bus 3 needs them`. `wanted`: the addresses the plan would have changed.
 */
export function heldNotes(
  wanted: string[],
  reserved: ReadonlyMap<string, PlanText>,
): PlanText[] {
  const byHolder = new Map<string, { holder: PlanText; what: PlanText[] }>()
  const said = new Set<string>()
  for (const address of wanted) {
    const holder = reserved.get(address)
    if (!holder) continue
    const usb = usbOf(address)
    const what = usb ? usbText(usb) : text('raw', { value: address })
    const key = JSON.stringify(holder)
    if (said.has(key + JSON.stringify(what))) continue
    said.add(key + JSON.stringify(what))
    const entry = byHolder.get(key) ?? { holder, what: [] }
    entry.what.push(what)
    byHolder.set(key, entry)
  }
  return [...byHolder.values()].map(({ holder, what }) =>
    text('note.keptForHolder', { what, holder }),
  )
}
