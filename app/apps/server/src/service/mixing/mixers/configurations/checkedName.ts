import { MixingInputError } from '../../console/mixingErrors'
import { MAX_SCENE_NAME } from '../../scenes/types'

/** What the app calls the default configuration, in each of its languages, without marks. */
const DEFAULT_NAMES = ['default', 'implicita']

const plain = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** A saved configuration's name, trimmed; throws when it is empty, too long, or the default one's, which two could not be told apart by. */
export function checkedName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > MAX_SCENE_NAME) {
    throw new MixingInputError(
      `A configuration's name is 1 to ${MAX_SCENE_NAME} characters`,
    )
  }
  if (DEFAULT_NAMES.includes(plain(trimmed))) {
    throw new MixingInputError(
      `"${trimmed}" is the default configuration's name: choose another`,
      'configurationNamedDefault',
    )
  }
  return trimmed
}
