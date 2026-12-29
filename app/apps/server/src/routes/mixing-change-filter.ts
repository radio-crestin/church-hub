import {
  type ChangeFilter,
  type ChangeSource,
  MixingInputError,
} from '../service/mixing'

const SOURCES: ChangeSource[] = [
  'operator',
  'console',
  'automation',
  'undo',
  'ai',
]

function list(url: URL, name: string): string[] | undefined {
  const value = url.searchParams.get(name)
  return value ? value.split(',').filter(Boolean) : undefined
}

function time(url: URL, name: string): number | undefined {
  const value = url.searchParams.get(name)
  if (value === null) return undefined
  const at = Number(value)
  if (!Number.isFinite(at)) {
    throw new MixingInputError(`\`${name}\` is a time in ms`)
  }
  return at
}

/** `?source=operator,ai&target=channel:3&since&until&group&ids=1,2&mixer=<console id>,virtual&agent=Codex&session=<terminal id>` as a change filter. */
export function parseChangeFilter(url: URL): ChangeFilter {
  const sources = list(url, 'source')
  if (sources?.some((source) => !SOURCES.includes(source as ChangeSource))) {
    throw new MixingInputError(`\`source\` is one of ${SOURCES.join(', ')}`)
  }
  const ids = list(url, 'ids')?.map(Number)
  if (ids?.some((id) => !Number.isInteger(id))) {
    throw new MixingInputError('`ids` are change ids')
  }
  return {
    sources: sources as ChangeSource[] | undefined,
    targets: list(url, 'target'),
    since: time(url, 'since'),
    until: time(url, 'until'),
    groupId: url.searchParams.get('group') ?? undefined,
    ids,
    mixers: list(url, 'mixer'),
    agents: list(url, 'agent'),
    sessions: list(url, 'session'),
  }
}
