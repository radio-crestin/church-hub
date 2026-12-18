import { chooseTake } from './chooseTake'
import { FORMAT_NAMES } from './formatNames'
import { importOutputs } from './importOutputs'
import { inPlaceFile } from './inPlaceFile'
import { missingMedia } from './missingMedia'
import { namesFor } from './namesFor'
import { proposeChannels } from './proposeChannels'
import { routingThen } from './routingThen'
import { routingToUse } from './routingToUse'
import { sessionTimeline } from './sessionTimeline'
import { takesSummary } from './takesSummary'
import type {
  ChannelCandidate,
  ImportChoice,
  ImportContext,
  ImportOutput,
  ImportPlan,
  ImportTrackPlan,
  ParsedSession,
  ProposedChannel,
  ReadSession,
  ScannedSession,
  UsbSource,
} from './types'
import { usbCoverage } from './usbCoverage'
import { usbSource } from './usbSource'

const day = (iso: string) => iso.slice(0, 10)

function candidatesFor(context: ImportContext): ChannelCandidate[] {
  return Array.from({ length: context.channels }, (_, i) => {
    const channel = i + 1
    const name = context.channelNames[String(channel)]
    const stage = context.stage.get(channel)
    return { channel, ...(name && { name }), ...(stage?.length && { stage }) }
  })
}

/** Only the clips of one take; every track stays, so track keys are the same for every take. */
function onlyTake(session: ParsedSession, id: string): ParsedSession {
  return {
    ...session,
    tracks: session.tracks.map((t) => ({
      ...t,
      clips: t.clips.filter((c) => c.take === id),
    })),
  }
}

/** The rate most outputs' files are at, each output's own rate, and every rate the import reads. */
function ratesOf(
  session: ParsedSession,
  read: ReadSession,
  outputs: ImportOutput[],
) {
  const rateOf = (o: ImportOutput): number | null => {
    const rates = new Set(
      session.tracks[o.track]?.clips.flatMap((c) => {
        const info = c.file ? read.infos.get(c.file) : undefined
        return info ? [info.sampleRate] : []
      }),
    )
    return rates.size === 1 ? ([...rates][0] as number) : null
  }
  const rates = outputs.map(rateOf)
  const count = new Map<number, number>()
  for (const r of rates) if (r) count.set(r, (count.get(r) ?? 0) + 1)
  // Only the files of what is imported (the chosen take) count: the other takes' rates don't matter.
  const files = new Set(
    session.tracks.flatMap((t) =>
      t.clips.flatMap((c) => (c.file ? [c.file] : [])),
    ),
  )
  const all = [
    ...new Set([...files].flatMap((f) => read.infos.get(f)?.sampleRate ?? [])),
  ].sort((a, b) => a - b)
  const sampleRate =
    [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ??
    all.at(-1) ??
    48000
  return { rates, all, sampleRate }
}

/** Tracks recorded from the console's USB ("In 5" = USB 5): the channel the console sends there, decided first. */
function usbMapping(
  session: ParsedSession,
  outputs: ImportOutput[],
  context: ImportContext,
  choice: ImportChoice,
) {
  const { snapshot, from } = routingToUse(context, choice.routingFrom)
  const byInput =
    session.tracks.some((t) => t.input) &&
    (session.inputsFromMixer || Boolean(context.routing) || Boolean(from))
  const channelNames = namesFor(snapshot, context.channelNames)
  const usbs = outputs.map((o) => {
    const numbers = session.tracks[o.track]?.input?.numbers
    return byInput && numbers?.length
      ? numbers[Math.min(o.side ?? 0, numbers.length - 1)]
      : undefined
  })
  const sources = new Map<number, UsbSource>()
  for (const usb of usbs) {
    if (usb !== undefined && !sources.has(usb)) {
      sources.set(
        usb,
        usbSource(context.routingKind, usb, snapshot, channelNames),
      )
    }
  }
  const taken = new Set<number>()
  // X32: the card carries the input channels in order; X Air: what each send carries, once the routing was read.
  const routingKnown =
    context.routingKind === 'x32' || snapshot?.kind === 'xair'
  const fixed = outputs.map((o, i): ProposedChannel | undefined => {
    const usb = usbs[i]
    const source = usb === undefined ? undefined : sources.get(usb)
    if (!source) return undefined
    if (source.mix) {
      return {
        channel: null,
        reason: `${o.name} ← In ${usb} = ${source.text}: the console's ${source.mix.startsWith('Main') ? 'main mix' : 'mix'}, a reference to listen to, not a channel to play into`,
      }
    }
    const channel = source.channels.find(
      (c) => c <= context.channels && !taken.has(c),
    )
    if (channel === undefined) {
      // Without the console's routing nothing is known: match by name. With it, the send says where the track
      // belongs, so never fall back to "Track N = Ch N".
      if (!routingKnown) return undefined
      const playable = source.channels.filter((c) => c <= context.channels)
      return {
        channel: null,
        reason: `${o.name} ← In ${usb} = ${source.text}: ${playable.length ? `${playable.map((c) => `Ch ${c}`).join(', ')} already ${playable.length === 1 ? 'takes' : 'take'} another track` : 'no channel plays it'}; choose one`,
      }
    }
    taken.add(channel)
    return { channel, reason: `${o.name} ← In ${usb} = ${source.text}` }
  })
  const mixes = usbs.map((usb) =>
    usb === undefined ? undefined : sources.get(usb)?.mix,
  )
  return { snapshot, from, byInput, channelNames, usbs, sources, fixed, mixes }
}

/**
 * The plan for one take of a read session (or the whole of it): its tracks with their files' rates, the file each
 * can use in place, and a proposed console channel per track with the reason.
 */
export function planImport(
  read: ReadSession,
  mediaFolders: string[],
  context: ImportContext,
  choice: ImportChoice = {},
): ScannedSession {
  const chosenTake = chooseTake(read.takes, choice.take)
  const session = chosenTake ? onlyTake(read.full, chosenTake.id) : read.full
  const warnings = [...read.warnings]
  const { startAt, end } = sessionTimeline(
    session,
    session.tracks.flatMap((t, i) => (t.muted ? [] : [i])),
  )
  const outputs = importOutputs(session, read.infos)
  const { rates, all, sampleRate } = ratesOf(session, read, outputs)
  if (all.length > 1) {
    warnings.push(
      `Files at ${all.map((r) => `${r / 1000} kHz`).join(' and ')}: converted to one rate.`,
    )
  }
  // Multichannel files keep their channel names from the console, when it has them.
  const names = outputs.map((o) =>
    session.channelOrder
      ? (context.channelNames[String(o.track + 1)] ?? o.name)
      : o.name,
  )
  const usb = usbMapping(session, outputs, context, choice)
  const leftOf = outputs.map((o, i) => (o.side === 1 ? i - 1 : undefined))
  const proposed = proposeChannels(names, candidatesFor(context), {
    byNumber: session.channelOrder,
    leftOf,
    fixed: usb.fixed,
  })

  const tracks: ImportTrackPlan[] = outputs.map((o, i) => {
    const track = session.tracks[o.track] as ParsedSession['tracks'][number]
    const live = track.clips.filter((c) => !c.muted)
    const { channel, reason } = proposed[i] as ProposedChannel
    const mix = usb.mixes[i]
    const input = usb.usbs[i]
    return {
      key: o.key,
      name: mix ? `${mix} (reference)` : (names[i] as string),
      clips: track.clips.length,
      missingClips: live.filter((c) => !c.file).length,
      muted: track.muted,
      sampleRate: rates[i] ?? null,
      inPlace: inPlaceFile(o, session, read.infos, startAt),
      channel,
      reason:
        track.clips.length === 0 && chosenTake
          ? 'No clip in this take'
          : reason,
      include: !track.muted && channel !== null && live.some((c) => c.file),
      ...(input !== undefined && { input: `In ${input}` }),
      ...(mix && { reference: true }),
    }
  })

  const mappingNotes: string[] = []
  let then: ImportPlan['routingThen']
  if (usb.byInput) {
    if (!session.inputsFromMixer) {
      mappingNotes.push(
        `The session doesn't name its audio device: its "In N" inputs are taken to be the console's USB N.`,
      )
    }
    const recordedUsb = [
      ...new Set(usb.usbs.filter((u): u is number => u !== undefined)),
    ].sort((a, b) => a - b)
    const recorded = tracks.flatMap((t, i) =>
      t.channel !== null && usb.usbs[i] !== undefined
        ? [
            {
              key: t.key,
              label: outputs[i]?.name ?? t.name,
              channel: t.channel,
            },
          ]
        : [],
    )
    const notes = usbCoverage(
      context.routingKind,
      usb.snapshot,
      recordedUsb,
      recorded,
      usb.channelNames,
    )
    if (notes.notRecorded) mappingNotes.push(notes.notRecorded)
    for (const copy of notes.copies) {
      const t = tracks.find((x) => x.key === copy.key)
      if (t && !t.alternative)
        t.alternative = { channel: copy.channel, reason: copy.text }
      mappingNotes.push(copy.text)
    }
    const when = chosenTake?.date
      ? day(chosenTake.date)
      : 'the day it was recorded'
    if (usb.from) {
      mappingNotes.push(
        `Mapped with the USB routing saved with "${usb.from.name}" (${day(usb.from.at)}).`,
      )
    } else if (usb.snapshot) {
      mappingNotes.push(
        `Mapped with the console's USB routing now; it may have been different on ${when}.`,
      )
      then = chosenTake?.date
        ? routingThen(context, chosenTake.date, recordedUsb, usb.sources)
        : undefined
      if (then) {
        mappingNotes.push(
          `"${then.name}" (${day(then.at)}), recorded on this console before that, had ${then.differs.join('; ')}: scan with routingFrom "${then.recordingId}" to map with that.`,
        )
      }
    } else {
      mappingNotes.push(
        "The console's USB routing wasn't read (no console connected): tracks are matched by name.",
      )
    }
  }

  return {
    session,
    outputs,
    infos: read.infos,
    plan: {
      format: session.format,
      formatName: FORMAT_NAMES[session.format],
      name: session.name,
      path: session.path,
      durationMs: Math.round(Math.max(0, end - startAt) * 1000),
      startAtMs: Math.round(startAt * 1000),
      sampleRate,
      sampleRates: all,
      tracks,
      missing: missingMedia(session),
      skipped: session.skipped,
      warnings,
      mediaFolders,
      device: context.device
        ? {
            ...(context.device.consoleId && { id: context.device.consoleId }),
            name: context.device.name,
          }
        : null,
      room: context.room ? { name: context.room.name } : null,
      channels: context.channels,
      channelNames: context.channelNames,
      ...(chosenTake && {
        takes: read.takes,
        take: chosenTake.id,
        takesSummary: takesSummary(
          read.takes,
          chosenTake,
          Boolean(choice.take),
        ),
      }),
      ...(mappingNotes.length && { mappingNotes }),
      ...(then && { routingThen: then }),
      ...(usb.from && { routingFrom: usb.from }),
    },
    ...(chosenTake && { take: chosenTake }),
  }
}
