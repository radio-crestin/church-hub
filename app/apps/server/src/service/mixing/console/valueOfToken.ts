import {
  fromWingModelToken,
  type ParameterMetadata,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

const NUMBERED = /\/par\/\d\d$/

/**
 * A scene token as the console's value. A WING's numbered parameters say
 * themselves what they are ("8" a choice, 8 a number), since their place in
 * the catalogue can't.
 */
export function valueOfToken(
  address: string,
  token: string,
  meta: ParameterMetadata,
): string | number {
  return token.startsWith('"') && NUMBERED.test(address)
    ? fromWingModelToken(token)
    : scnTokenToHuman(token, meta)
}
