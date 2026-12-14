/**
 * Splits weighted files into `total` shards of about the same weight: the
 * heaviest file first, each into the lightest shard so far (ties by name
 * and by shard number, so every job of a run computes the same split).
 */
export function balanceShards(
  weights: Map<string, number>,
  total: number,
): string[][] {
  const shards = Array.from({ length: total }, () => ({
    files: [] as string[],
    weight: 0,
  }))
  const heaviestFirst = [...weights].sort(
    ([fileA, a], [fileB, b]) => b - a || fileA.localeCompare(fileB),
  )
  for (const [file, weight] of heaviestFirst) {
    const lightest = shards.reduce((min, shard) =>
      shard.weight < min.weight ? shard : min,
    )
    lightest.files.push(file)
    lightest.weight += weight
  }
  return shards.map((shard) => shard.files.sort())
}
