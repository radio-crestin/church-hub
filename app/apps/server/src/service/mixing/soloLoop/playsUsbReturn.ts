import { pad2 } from '@church-hub/mixer-osc'

import type { ConsoleRead } from './types'
import { blockOf } from '../routing/blockOf'
import type { ConsoleKind } from '../types'

/** Whether a channel plays the computer instead of its input (X32: its input block comes from the card). */
export function playsUsbReturn(
  read: ConsoleRead,
  kind: ConsoleKind,
  channel: number,
): boolean {
  if (kind === 'xair') return read(`/ch/${pad2(channel)}/preamp/rtnsw`) === 'ON'
  if (kind === 'wing') {
    const at = `/ch/${pad2(channel)}/config`
    return (
      read(`${at}/${read(`${at}/altsrc`) === 'ON' ? 'altgrp' : 'srcgrp'}`) ===
      'USB'
    )
  }
  const set = read('/config/routing/routswitch') === 'PLAY' ? 'PLAY' : 'IN'
  return String(
    read(`/config/routing/${set}/${blockOf(channel)}`) ?? '',
  ).startsWith('CARD')
}
