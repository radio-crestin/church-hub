import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useBroadcastAction } from './useBroadcastAction'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import { errorPlanText } from '../../utils/errorPlanText'
import { planText } from '../../utils/planText'
import type { AiMixingFile, AiMixingLook, AiMixingPlan } from '../types'
import { broadcastErrorText } from '../utils/broadcastErrorText'

/** Long enough to look at the desk first; Changes undoes it after that. */
const UNDO_SHOWN_MS = 12_000

interface Import {
  files?: AiMixingFile[]
  fingerprint: string
}

/**
 * Importing AI Mixing's virtual mixer: `look` is what it would bring, from this computer or from the files chosen,
 * and `apply` brings it, saying so with an Undo. Refused (a service went live, AI Mixing saved again), it says why
 * and looks again.
 */
export function useAiMixingImport(onImported: () => void) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()
  const [files, setFiles] = useState<AiMixingFile[] | undefined>()
  const look = useMixingTool<AiMixingLook>(
    'broadcast',
    'broadcast_import_plan',
    files ? { files } : {},
  )
  const { run, isPending } = useBroadcastAction<Import, { groupId: string }>(
    'broadcast_import',
  )

  const choose = useCallback(async (chosen: File[]) => {
    const read = chosen.map(async (file) => ({
      name: file.name,
      text: await file.text(),
    }))
    setFiles(await Promise.all(read))
  }, [])

  const apply = (plan: AiMixingPlan) =>
    run({ files, fingerprint: plan.fingerprint }, ({ groupId }) => {
      const count = plan.brings.channels.length
      showToast(t('broadcast.import.done', { count }), 'success', {
        duration: UNDO_SHOWN_MS,
        action: {
          label: t('changes.undo'),
          onClick: () => undo.mutate({ target: { groupId } }),
        },
      })
      onImported()
    })

  const said = errorPlanText(look.error)
  const error =
    look.error && (said ? planText(said, t) : broadcastErrorText(look.error, t))
  return { look, error, choose, apply, isImporting: isPending }
}
