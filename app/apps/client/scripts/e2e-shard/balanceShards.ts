/**
 * Splits weighted files into `total` shards of about the same weight: the
 * heaviest file first, each into the lightest shard so far (ties by name
 * and by shard number, so every job of a run computes the same split).
 * The first shard starts with `firstHas` already on it, the last one with
 * the files of `lastTakes`.
 */
export function balanceShards(
  weights: ReadonlyMap<string, number>,
  total: number,
  firstHas = 0,
  lastTakes: readonly string[] = [],
): string[][] {
  const shards = Array.from({ length: total }, () => ({
    files: [] as string[],
    weight: 0,
  }))
  const add = (shard: (typeof shards)[number], file: string) => {
    shard.files.push(file)
    shard.weight += weights.get(file) ?? 0
  }
  const [first, last] = [shards[0], shards.at(-1)]
  if (!first || !last) return []
  first.weight += firstHas
  for (const file of lastTakes) add(last, file)
  const heaviestFirst = [...weights]
    .filter(([file]) => !lastTakes.includes(file))
    .sort(([fileA, a], [fileB, b]) => b - a || fileA.localeCompare(fileB))
  for (const [file] of heaviestFirst)
    add(
      shards.reduce((min, shard) => (shard.weight < min.weight ? shard : min)),
      file,
    )
  return shards.map((shard) => shard.files.sort())
}
