import { mixingRequest } from '../../service/mixingRequest'
import type { MixerTag } from '../../types'
import type { ConfigurationSwitch, Mixer, MixerConfiguration } from '../types'

const base = (mixerId: string) =>
  `mixers/${encodeURIComponent(mixerId)}/configurations`

/** The consoles and the virtual mixer, with their configurations. */
export const fetchMixers = () => mixingRequest<Mixer[]>('mixers')

/** Keeps how the mixer is now as a new configuration, or over one (`configId`), and puts it on it. */
export function saveMixerConfiguration(
  mixerId: string,
  input: { name: string } | { configId: number },
) {
  return mixingRequest<{ mixer: MixerTag; configuration: MixerConfiguration }>(
    'configId' in input
      ? `${base(mixerId)}/${input.configId}/save`
      : base(mixerId),
    'configId' in input ? {} : input,
  )
}

/** Switches the mixer to a configuration, or says what that would change (`dryRun`). */
export function applyMixerConfiguration(
  mixerId: string,
  configId: number,
  dryRun: boolean,
) {
  return mixingRequest<ConfigurationSwitch>(
    `${base(mixerId)}/${configId}/apply`,
    { dryRun },
  )
}

export function renameMixerConfiguration(
  mixerId: string,
  configId: number,
  name: string,
) {
  return mixingRequest<MixerConfiguration>(
    `${base(mixerId)}/${configId}`,
    { name },
    'PUT',
  )
}

export function deleteMixerConfiguration(mixerId: string, configId: number) {
  return mixingRequest<{ deleted: number }>(
    `${base(mixerId)}/${configId}`,
    undefined,
    'DELETE',
  )
}
