import { useMixingTool } from '../../agents/hooks/useMixingTool'

interface PerformerListResult {
  performers: { id: string; name: string; role: string }[]
  notInRoom: { id: string; name: string; role: string }[]
}

/** Every performer, by name: on the stage or not; undefined until read. */
export function usePerformerNames() {
  const list = useMixingTool<PerformerListResult>(
    'performers',
    'performer_list',
  )
  const data = list.data
  return data
    ? [...data.performers, ...data.notInRoom]
        .map(({ id, name, role }) => ({ id, name, role }))
        .sort((a, b) => a.name.localeCompare(b.name))
    : undefined
}
