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
  undeleteMixScene,
} from '../service/mixScenes'
import type { MixScene, SceneKind } from '../types'
import { sceneName } from '../utils/sceneName'
import { setupKinds } from '../utils/setupKinds'

/** The scene as a .scn file, to save it. */
async function sceneText(id: number): Promise<string> {
  const response = await serverFetch(mixSceneFileUrl(id))
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.text()
}

/**
 * Taking, restoring, renaming, importing and deleting snapshots and backups.
 * Nothing asks to confirm: a restore says what it did with Undo (one change
 * group), and a delete offers Undo too (the same scene comes back).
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
  const restore = useMixingMutation(
    async ({ scene, withSetup }: { scene: MixScene; withSetup?: boolean }) => {
      const result = await restoreMixScene(scene.id, withSetup)
      const name = sceneName(scene, t, i18n.language)
      const kept = setupKinds(
        result.held.map((held) => held.setup),
        t,
        i18n.language,
      )
      const { groupId } = result
      if (!groupId) {
        showToast(
          result.partial
            ? t('scenes.restoreFailed', { address: result.failed?.address })
            : kept
              ? t('scenes.onlySetupDiffers', { name, kinds: kept })
              : t('scenes.nothingToRestore', { name }),
          result.partial ? 'error' : 'info',
        )
        return result
      }
      const message = result.partial
        ? t('scenes.restoredPartly', {
            name,
            address: result.failed?.address,
          })
        : [
            t('scenes.restored', { name, count: result.applied }),
            kept && t('scenes.setupKept', { kinds: kept }),
          ]
            .filter(Boolean)
            .join(' ')
      showToast(message, result.partial ? 'error' : 'success', {
        action: {
          label: t('changes.undo'),
          onClick: () => undo.mutate({ target: { groupId } }),
        },
      })
      return result
    },
    'mixing-write',
  )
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
    await deleteMixScene(scene.id)
    showToast(
      t('scenes.deleted', { name: sceneName(scene, t, i18n.language) }),
      'info',
      {
        action: {
          label: t('changes.undo'),
          onClick: () =>
            void undeleteMixScene(scene.id).catch(() =>
              showToast(t('scenes.undoDeleteFailed'), 'error'),
            ),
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
