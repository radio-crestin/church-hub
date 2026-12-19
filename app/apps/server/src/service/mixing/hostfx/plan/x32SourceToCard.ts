import { check, inRange } from './check'
import type { PlanBuilder } from './PlanBuilder'
import {
  X32_BORROW_ORDER,
  X32_BORROW_SETS,
  X32_OUTPUT_SETS,
  type X32OutputSet,
  x32OutputAddress,
  x32OutputIndexes,
} from './x32OutputSets'
import { x32OutputSourceText } from './x32OutputSourceText'
import { type PlanText, text } from '../../planText/planText'
import { blockChannels } from '../../routing/blockChannels'
import { blockOf } from '../../routing/blockOf'
import { x32InputSet } from '../../routing/x32InputSet'
import type { SlotClaim } from '../types'

/** An X32 output source to bring to the card: a bus, or Main L/R. */
export interface CardSource {
  /** The output source code (x32OutputSourceLabel). */
  source: number
  /** "Bus 3", "Main L" */
  label: PlanText
}

const CARD_ORDER = ['25-32', '17-24', '9-16', '1-8'] as const

/**
 * Gets a bus onto a card output: an output set (P16, XLR or aux outputs) on
 * a card block, with one of its outputs patched to it. Prefers a block that
 * already has it, then a free output (source OFF) on a set already on the
 * card, then a free output on a new block. A stock X32 has every output
 * patched, so failing that it borrows one, with a warning; removing the slot
 * gives the output its source back. Returns the USB channel it arrives on.
 * `undoBy` says what puts the console back, for the warnings ("removing the
 * slot"; a monitor: "releasing it").
 */
export function x32SourceToCard(
  plan: PlanBuilder,
  { source, label: what }: CardSource,
  usbSend: number | undefined,
  returns: number[],
  others: SlotClaim[],
  undoBy: PlanText = text('undo.removeSlot'),
): number {
  const set = x32InputSet(plan.snapshot)
  const claimedValue = (address: string) =>
    others.find((s) => address in s.requires)?.requires[address]
  const claimedSet = (s: X32OutputSet) =>
    others.some((o) =>
      Object.entries(o.requires).some(
        ([address, value]) =>
          address.startsWith('/config/routing/CARD/') && value === s.source,
      ),
    )
  const outputSetOf = (block: string) =>
    X32_OUTPUT_SETS.find(
      (s) => s.source === String(plan.value(`/config/routing/CARD/${block}`)),
    )
  const outputSource = (address: string): number | undefined => {
    const now = plan.value(address)
    return now === undefined || now === '' || !Number.isFinite(Number(now))
      ? undefined
      : Number(now)
  }
  const free = (address: string) => {
    const now = outputSource(address)
    const claimed = claimedValue(address)
    return (
      (now === 0 || now === source) &&
      (claimed === undefined || claimed === source)
    )
  }
  /** An output no other slot uses, whose source the console told us (or removing couldn't put it back). */
  const borrowable = (address: string) =>
    outputSource(address) !== undefined && claimedValue(address) === undefined
  const allOff = (s: X32OutputSet) =>
    x32OutputIndexes(s).every((i) => outputSource(x32OutputAddress(s, i)) === 0)
  // Blocks that must keep carrying their inputs: ours and other slots' returns, and blocks playing the card.
  const usable = (block: string) => {
    if (returns.some((c) => blockOf(c) === block)) return false
    if (
      String(plan.value(`/config/routing/${set}/${block}`) ?? '').startsWith(
        'CARD',
      )
    )
      return false
    const claimed = claimedValue(`/config/routing/CARD/${block}`)
    return (
      claimed === undefined || X32_OUTPUT_SETS.some((s) => s.source === claimed)
    )
  }

  let choice: { block: string; set: X32OutputSet; index: number } | undefined
  if (usbSend !== undefined) {
    check(inRange(usbSend, 32), 'X32 USB channels are 1-32.')
    const block = blockOf(usbSend)
    check(
      usable(block),
      `USB ${usbSend} is in card block ${block}, which carries inputs back for a return or insert: pick a USB channel in another block.`,
      text('refused.usbBlockBusy', { usb: usbSend, block }),
    )
    const index = usbSend - (blockChannels(block)[0] as number)
    const current = outputSetOf(block)
    const reaches = (s: X32OutputSet) =>
      index < s.count && (s === current || !claimedSet(s))
    const fits = X32_OUTPUT_SETS.filter(
      (s) => reaches(s) && free(x32OutputAddress(s, index)),
    )
    const borrow = (
      current ? [current, ...X32_BORROW_SETS] : X32_BORROW_SETS
    ).filter((s) => reaches(s) && borrowable(x32OutputAddress(s, index)))
    const pick =
      fits.find((s) => s === current) ??
      fits.find(allOff) ??
      fits[0] ??
      borrow[0]
    check(
      pick !== undefined,
      `No output can reach USB ${usbSend}: other slots use them, or the console didn't say what they play. Pick another USB channel.`,
      text('refused.usbUnreachable', { usb: usbSend }),
    )
    choice = { block, set: pick, index }
  } else {
    const onCard = CARD_ORDER.filter(usable).flatMap((block) => {
      const s = outputSetOf(block)
      return s ? [{ block, set: s }] : []
    })
    for (const { block, set: s } of onCard) {
      const index = x32OutputIndexes(s).find(
        (i) => outputSource(x32OutputAddress(s, i)) === source,
      )
      if (index !== undefined) {
        choice = { block, set: s, index }
        break
      }
    }
    if (!choice) {
      for (const { block, set: s } of onCard) {
        const index = x32OutputIndexes(s).find((i) =>
          free(x32OutputAddress(s, i)),
        )
        if (index !== undefined) {
          choice = { block, set: s, index }
          break
        }
      }
    }
    const newBlock = CARD_ORDER.find(
      (b) =>
        usable(b) && claimedValue(`/config/routing/CARD/${b}`) === undefined,
    )
    if (!choice && newBlock) {
      const sets = X32_OUTPUT_SETS.filter(
        (s) =>
          !claimedSet(s) &&
          x32OutputIndexes(s).some((i) => free(x32OutputAddress(s, i))),
      )
      const pick = sets.find(allOff) ?? sets[0]
      const index = pick
        ? x32OutputIndexes(pick).find((i) => free(x32OutputAddress(pick, i)))
        : undefined
      if (pick && index !== undefined)
        choice = { block: newBlock, set: pick, index }
    }
    if (!choice) {
      for (const { set: s, index } of X32_BORROW_ORDER) {
        if (!borrowable(x32OutputAddress(s, index))) continue
        const block =
          onCard.find((o) => o.set === s)?.block ??
          (claimedSet(s) ? undefined : newBlock)
        if (block) {
          choice = { block, set: s, index }
          break
        }
      }
    }
    check(
      choice !== undefined,
      newBlock
        ? "No P16, aux or XLR output can carry the bus: other slots use them, or the console didn't say what they play (so they couldn't be put back)."
        : 'No card block is free to carry the bus: each carries inputs back for a return, an insert or a playback.',
      text(newBlock ? 'refused.noOutputForBus' : 'refused.noCardBlock'),
    )
  }

  const { block, set: outputs, index } = choice
  const usb = (blockChannels(block)[0] as number) + index
  const output = text(`label.output.${outputs.key}`, {
    n: outputs.first + index,
  })
  const range = text(`label.outputs.${outputs.key}`, {
    range: `${outputs.first}-${outputs.first + outputs.count - 1}`,
  })
  const outputAddress = x32OutputAddress(outputs, index)
  const played = outputSource(outputAddress) ?? 0
  plan.want(
    outputAddress,
    source,
    text('purpose.outputCarries', { output, what, usb }),
  )
  const cardAddress = `/config/routing/CARD/${block}`
  const before = plan.value(cardAddress)
  if (
    plan.want(
      cardAddress,
      outputs.source,
      text('purpose.cardCarries', { block, what: range }),
    )
  ) {
    const line =
      before === undefined
        ? text('note.cardBlockMovedUnknown', { block, outputs: range })
        : text('note.cardBlockMoved', { block, before, outputs: range })
    // A block that carried inputs: a multitrack recording loses every one of those tracks.
    if (before !== undefined && /^(AN|A|B)\d/.test(String(before))) {
      plan.warnings.push(
        text('warning.cardBlockLosesTracks', {
          line,
          block,
          inputs: String(before).replace(/^(AN|A|B)/, ''),
          undoBy,
        }),
      )
    } else {
      plan.notes.push(line)
    }
  }
  const listener = text(
    outputs.port === 'p16' ? 'label.listener.p16' : 'label.listener.plugged',
  )
  if (played !== 0 && played !== source) {
    const isBus = source >= 4 && source <= 19
    plan.warnings.push(
      text('warning.outputBorrowed', {
        output,
        played: x32OutputSourceText(played),
        what,
        listener,
        heard: isBus ? text('label.theBus') : what,
        undoBy,
      }),
    )
  } else {
    plan.notes.push(
      outputs.port === 'p16'
        ? text('note.toCardThroughP16', { what, output, listener })
        : text('note.toCardThroughOutput', { what, output }),
    )
  }
  return usb
}
