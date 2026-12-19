import type { ObsRequester } from '../obsRequester'

export type InputSettings = Record<string, unknown>

/** An input's own settings (its device, its file). */
export async function readSettings(
  obs: ObsRequester,
  inputName: string,
): Promise<InputSettings> {
  const { inputSettings } = await obs.request<{
    inputSettings?: InputSettings
  }>('GetInputSettings', { inputName })
  return inputSettings ?? {}
}
