import type { StageRow } from './stageRows'
import type { StageMic } from '../types'

export interface RowWarning {
  key: 'condenserNoPhantom' | 'ribbonPhantom' | 'sharedInput' | 'twoOnOne'
  values: Record<string, string>
}

/** A mic's type from itself or the library it links to. */
type TypeOf = (mic: StageMic) => StageMic['micType']

/**
 * What to watch out for on a row, from the console's live input: phantom
 * off under a condenser, on under a ribbon, one preamp shared by channels,
 * two things wired to the one channel. The server says the same to agents
 * (room_find_input).
 */
export function rowWarnings(row: StageRow, typeOf: TypeOf): RowWarning[] {
  const live = row.live
  const warnings: RowWarning[] = []
  for (const mic of row.mics) {
    const type = typeOf(mic)
    if (type === 'condenser' && live?.phantom === false)
      warnings.push({ key: 'condenserNoPhantom', values: { mic: mic.name } })
    if (type === 'ribbon' && live?.phantom === true)
      warnings.push({ key: 'ribbonPhantom', values: { mic: mic.name } })
  }
  if (live?.sharesInputWith?.length)
    warnings.push({
      key: 'sharedInput',
      values: { channels: live.sharesInputWith.join(', ') },
    })
  if (row.channel !== null && row.mics.length + row.sources.length > 1)
    warnings.push({ key: 'twoOnOne', values: {} })
  return warnings
}
