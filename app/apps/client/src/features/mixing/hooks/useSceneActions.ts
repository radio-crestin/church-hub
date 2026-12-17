import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { saveFile } from '~/utils/saveFile'
import { serverFetch } from '~/utils/serverFetch'
import { useMixingMutation } from './useMixingMutation'
import { useUndoMixChange } from './useUndoMixChange'
import {
  deleteMixScene,
  importMixScene,
  mixSceneFileUrl,
  renameMixScene,
  restoreMixScene,
  takeMixScene,
} from '../service/mixScenes'
import type { MixScene, SceneKind } from '../types'
import { sceneName } from '../utils/sceneName'

/** The scene's file text, kept before a delete so Undo can bring it back. */
async function sceneText(id: number): Promise<string> {
  const response = await serverFetch(mixSceneFileUrl(id))
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.text()
}

/**
 * Taking, restoring, renaming, importing and deleting snapshots and backups.
 * Nothing asks to confirm: a restore says what it did with Undo (one change
 * group), and a delete offers Undo too (the scene comes back from its file).
 */
export function useSceneActions() {
  const { t, i18n } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()

  const take = useMixingMutation(
    (input: { kind: SceneKind; name?: string; capture?: boolean }) =>
      takeMixScene(input),
  )
  const rename = useMixingMutation(
    ({ id, name }: { id: number; name: string }) => renameMixScene(id, name),
  )
  const restore = useMixingMutation(async (scene: MixScene) => {
    const result = await restoreMixScene(scene.id)
    const name = sceneName(scene, t, i18n.language)
    const { groupId } = result
    if (!groupId) {
      showToast(t('scenes.nothingToRestore', { name }), 'info')
      return result
    }
    showToast(
      t('scenes.restored', { name, count: result.applied }),
      'success',
      {
        action: {
          label: t('changes.undo'),
          onClick: () => undo.mutate({ target: { groupId } }),
        },
      },
    )
    return result
  }, 'mixing-write')
  const importFile = useMixingMutation(
    async (input: { file: File; kind: SceneKind; consoleId?: string | null }) =>
      importMixScene({
        text: await input.file.text(),
        fileName: input.file.name,
        kind: input.kind,
        consoleId: input.consoleId,
      }),
  )
  const remove = useMixingMutation(async (scene: MixScene) => {
    const text = await sceneText(scene.id)
    await deleteMixScene(scene.id)
    showToast(
      t('scenes.deleted', { name: sceneName(scene, t, i18n.language) }),
      'info',
      {
        action: {
          label: t('changes.undo'),
          onClick: () =>
            void importMixScene({
              text,
              fileName: `${scene.name}.scn`,
              kind: scene.kind,
              consoleId: scene.consoleId,
            }).catch(() => showToast(t('scenes.undoDeleteFailed'), 'error')),
        },
      },
    )
  })
  const download = useMixingMutation(async (scene: MixScene) => {
    const name = sceneName(scene, t, i18n.language).replace(
      /[\\/:*?"<>|]+/g,
      '-',
    )
    return saveFile({
      content: await sceneText(scene.id),
      defaultFilename: `${name}.scn`,
      filterName: t('scenes.fileType'),
      extensions: ['scn'],
      mimeType: 'text/plain',
    })
  })
  return { take, rename, restore, importFile, remove, download }
}
