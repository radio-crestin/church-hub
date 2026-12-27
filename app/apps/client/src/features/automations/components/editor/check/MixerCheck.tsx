import { useTranslation } from 'react-i18next'

import type { MixValue } from '~/features/mixing/types'
import { PreviewList } from './PreviewList'
import { TryButton } from './TryButton'
import { useAutomations } from '../../../hooks/useAutomations'
import { useEditedMixer } from '../../../hooks/useEditedMixer'
import { useMixPreview } from '../../../hooks/useMixPreview'
import { useSentences } from '../../../hooks/useSentences'
import type { MixerRef } from '../../../types'

interface MixerCheckProps {
  mixer: MixerRef | null
  values: MixValue[]
}

/** What the automation would change on the mixer now, and a try of it: nothing moves before the try. */
export function MixerCheck({ mixer, values }: MixerCheckProps) {
  const { t } = useTranslation('automations')
  const { connected } = useEditedMixer(mixer)
  const context = useSentences()(mixer)
  const { data: preview, isError } = useMixPreview(mixer, values, connected)
  // During a try the mixer already has them: "nothing would change" says little.
  const isTrying = Boolean(useAutomations().data?.trying)

  if (!connected) {
    return (
      <p className="mt-4 text-sm text-fg-hint">{t('editor.check.offline')}</p>
    )
  }
  return (
    <>
      {!isTrying && (
        <h3 className="mt-5 text-sm font-semibold text-fg">
          {t('editor.check.now')}
        </h3>
      )}
      {isError ? (
        <p role="alert" className="mt-1 text-sm text-fg">
          {t('editor.check.failed')}
        </p>
      ) : preview ? (
        <>
          {!isTrying && (
            <PreviewList
              preview={preview}
              asked={values.length}
              context={context}
            />
          )}
          <TryButton
            mixer={mixer}
            mixerName={preview.mixer.name ?? t('row.anyMixer')}
            values={values}
          />
        </>
      ) : (
        <p className="mt-1 text-sm text-fg-hint">{t('editor.check.reading')}</p>
      )}
    </>
  )
}
