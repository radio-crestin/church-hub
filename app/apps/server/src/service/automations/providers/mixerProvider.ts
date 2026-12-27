import { keyId } from './keyId'
import { mixerTag } from '../../mixing/mixers/consoleTag'
import type { MixerRef, MixerTag } from '../../mixing/mixers/types'
import { getSongById } from '../../songs/songs'
import type { AutomationDraft, AutomationProvider } from '../list/types'
import { mixerAutomationKey } from '../mixer/automationKey'
import { readMixerAutomations } from '../mixer/store/readMixerAutomations'
import { switchMixerAutomation } from '../mixer/switchMixerAutomation'
import { knownScenes } from '../problems/knownScenes'
import { lostScenes } from '../problems/lostScenes'
import { mixerClashes } from '../problems/mixerClashes'
import type { AutomationProblem, MixerAutomation } from '../types'

const songsOf = ({ trigger }: MixerAutomation) =>
  trigger.kind === 'song'
    ? trigger.songIds.map((id) => ({
        id,
        title: getSongById(id)?.title ?? null,
      }))
    : []

function problemsOf(
  automation: MixerAutomation,
  all: MixerAutomation[],
  scenes: Set<string>,
  mixer: MixerTag | null,
): AutomationProblem[] {
  const { trigger } = automation
  return [
    ...(trigger.kind === 'scene' ? lostScenes(trigger.scenes, scenes) : []),
    ...songsOf(automation).flatMap(({ id, title }): AutomationProblem[] =>
      title === null ? [{ kind: 'lostSong', songId: id }] : [],
    ),
    ...(automation.mixer && !mixer?.name
      ? [{ kind: 'lostMixer' } as const]
      : []),
    ...mixerClashes(automation, all),
  ]
}

const tagOf = (mixer: MixerRef | null) =>
  mixer && mixerTag(mixer.kind, mixer.id)

/** The automations people make for a mixer. */
export const mixerProvider: AutomationProvider = {
  kind: 'mixer',
  type: 'mixer',
  view: ['mixing.view'],
  change: 'mixing.control',
  list: async () => {
    const all = readMixerAutomations()
    const scenes = await knownScenes()
    return all.map((automation): AutomationDraft => {
      const mixer = tagOf(automation.mixer)
      return {
        key: mixerAutomationKey(automation.id),
        what: {
          kind: 'mixer',
          automation,
          mixer,
          songs: songsOf(automation),
        },
        enabled: automation.enabled,
        problems: problemsOf(automation, all, scenes, mixer),
      }
    })
  },
  setEnabled: (key, enabled) =>
    switchMixerAutomation(Number(keyId(key)), enabled),
}
