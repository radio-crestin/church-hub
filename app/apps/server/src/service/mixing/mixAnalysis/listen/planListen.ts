import { pad2 } from '@church-hub/mixer-osc'

import { planWingListen } from './planWingListen'
import { planX32Listen } from './planX32Listen'
import { planXairListen } from './planXairListen'
import type { ListenWant, PlannedListen } from './types'
import type { RoutingKind, RoutingSnapshot } from '../../routing/types'
import { wingUserAddresses } from '../../routing/wing/wingUserSignals'
import { x32TapAddresses } from '../taps/x32TapAddresses'
import type { UsbSend } from '../types'

interface ListenOn {
  sends: UsbSend[]
  wants: ListenWant[]
  /** The sends something else on the computer uses. */
  kept: ReadonlySet<number>
  names: Record<string, string>
}

/** Each want on the console's USB, as its family routes it. */
export function planListen(
  snapshot: RoutingSnapshot,
  { sends, wants, kept, names }: ListenOn,
): PlannedListen {
  switch (snapshot.kind) {
    case 'xair':
      return planXairListen(snapshot, sends, wants, kept, names)
    case 'wing':
      return planWingListen(snapshot, sends, wants, kept)
    case 'x32':
      return planX32Listen(snapshot, wants, kept)
  }
}

/** What planning a listen reads besides the USB routing: the outputs, and a WING's user signals. */
export function listenAddresses(kind: RoutingKind): string[] {
  switch (kind) {
    case 'xair':
      return []
    case 'wing':
      return [
        ...wingUserAddresses(),
        ...['local', 'aux'].flatMap((port) =>
          Array.from({ length: 8 }, (_, i) => i + 1).flatMap((n) => [
            `/routing/${port}/${pad2(n)}/grp`,
            `/routing/${port}/${pad2(n)}/in`,
          ]),
        ),
      ]
    case 'x32':
      return x32TapAddresses()
  }
}
