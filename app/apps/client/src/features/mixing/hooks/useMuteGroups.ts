import { useConsoleSection } from '../routing-fx/hooks/useConsoleSection'

const SECTION = ['config/mute'] as const
const GROUP = /^\/config\/mute\/(\d+)$/

/** The console's mute groups (X Air 4, X32 6): each one's switch, and whether it mutes now. */
export function useMuteGroups() {
  const { data } = useConsoleSection(SECTION)
  return (data ?? []).flatMap((info) => {
    const number = Number(GROUP.exec(info.address)?.[1])
    return number ? [{ info, number, muting: info.value === true }] : []
  })
}
