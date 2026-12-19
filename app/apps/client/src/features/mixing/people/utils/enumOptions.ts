type Option<T> = { value: T; label: string }

/** A select's options for a fixed list of values, "Not set" first when it may be left empty. */
export function enumOptions<T extends string>(
  values: readonly T[],
  label: (value: T) => string,
): Option<T>[]
export function enumOptions<T extends string>(
  values: readonly T[],
  label: (value: T) => string,
  notSet: string,
): Option<T | ''>[]
export function enumOptions<T extends string>(
  values: readonly T[],
  label: (value: T) => string,
  notSet?: string,
): Option<T | ''>[] {
  return [
    ...(notSet === undefined ? [] : [{ value: '' as const, label: notSet }]),
    ...values.map((value) => ({ value, label: label(value) })),
  ]
}
