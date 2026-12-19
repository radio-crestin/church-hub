import {
  type MixParamInfo,
  readTargetParams,
} from '../../console/readTargetParams'
import { parseTargetKey } from '../../parseTargetKey'

/** A target's parameters as the console has them now, by name (`eq/2/g`): what `of` draws. */
export async function paramsOf(
  key: string,
): Promise<Map<string, MixParamInfo>> {
  const infos = await readTargetParams(parseTargetKey(key))
  return new Map(infos.map((info) => [info.param, info]))
}
