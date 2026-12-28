import type { TFunction } from 'i18next'

/** A configuration's name as the operator reads it: the default one's (id 0) in the app's language. */
export function configurationName(
  { id, name }: { id: number; name: string },
  t: TFunction,
): string {
  return id === 0 ? t('mixing:mixers.default') : name
}
