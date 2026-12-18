/**
 * A requirement pip takes from PyPI and nothing else: a name, optional extras
 * and version constraints. No URLs, paths, flags or markers.
 */
const SPEC =
  /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?(?:\[[A-Za-z0-9._-]+(?:,[A-Za-z0-9._-]+)*\])?(?:(?:===|==|!=|~=|>=|<=|>|<)[A-Za-z0-9.*+!_-]+(?:,(?:===|==|!=|~=|>=|<=|>|<)[A-Za-z0-9.*+!_-]+)*)?$/

export const validPackageSpec = (spec: string) =>
  spec.length <= 120 && SPEC.test(spec.trim())
