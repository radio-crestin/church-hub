import { stageByChannel } from './stageByChannel'
import type { ImportContext } from './types'
import { currentSession, readMixState } from '../../console/consoleConnection'
import { mixingLogger } from '../../logger'
import { findPerformer } from '../../performers/findPerformer'
import { requireRoom } from '../../rooms/requireRoom'
import { readRouting } from '../../routing/readRouting'
import { routingKindOf } from '../../routing/routingKindOf'
import { USB_CHANNELS } from '../../routing/usbChannels'
import { readStage } from '../../stage/readStage'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { currentConsole } from '../currentConsole'
import { channelNamesNow } from '../recorder/channelNamesNow'

/**
 * What an import's channels are proposed against: the connected console's channel names (an X Air's aux return as
 * 17-18) and USB routing, in the room the console mixes in, with that room's stage by channel (its mics, sources and
 * the performers on them), so a track named after a mic or a person goes to its channel. With no console connected:
 * nothing but the chosen console's kind.
 */
export async function importContext(): Promise<ImportContext> {
  const session = currentSession()
  if (!session) {
    const routingKind = routingKindOf(getActiveConsole().console?.kind ?? 'x32')
    return {
      device: null,
      room: null,
      routingKind,
      channels: USB_CHANNELS[routingKind],
      channelNames: {},
      stage: new Map(),
      routing: null,
    }
  }
  const routingKind = routingKindOf(session.address.kind)
  const channelNames = channelNamesNow()
  const aux = readMixState()
    .returns.find((strip) => strip.kind === 'auxin')
    ?.name.trim()
  if (routingKind === 'xair' && aux) {
    channelNames['17'] = aux
    channelNames['18'] = aux
  }
  // What each USB channel carries now, so a track recorded from "In 5" maps to the channel on USB 5.
  const routing = await readRouting(session).catch((error) => {
    mixingLogger.warn('Import: the USB routing was not read', {
      error: String(error),
    })
    return null
  })
  const room = requireRoom()
  return {
    device: currentConsole().device,
    room: { id: room.id, name: room.name },
    routingKind,
    channels: USB_CHANNELS[routingKind],
    channelNames,
    stage: stageByChannel(
      readStage(room.id),
      (performerId) => findPerformer(performerId)?.name,
    ),
    routing,
  }
}
