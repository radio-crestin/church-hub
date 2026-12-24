import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ImportPreview } from './ImportPreview'
import { ImportWhere } from './ImportWhere'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useAiMixingImport } from '../hooks/useAiMixingImport'

/**
 * Import from AI Mixing: what was found on this computer (or in the files chosen), all it would bring and what can't
 * come, before anything changes; then one press brings it, and one Undo takes it back.
 */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mixing')
  const input = useRef<HTMLInputElement>(null)
  const { look, error, choose, apply, isImporting } = useAiMixingImport(onClose)
  const plan = look.data?.found ? look.data : null
  const missing = look.data?.found === false ? look.data : null
  const ready = plan !== null && !error && !plan.same && plan.blocked === null

  return (
    <HostFxDialog
      title={t('broadcast.import.title')}
      description={t('broadcast.import.description')}
      onClose={onClose}
      testId="broadcast-import"
      footer={
        <>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            multiple
            hidden
            data-testid="broadcast-import-files"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              event.target.value = ''
              if (files.length > 0) void choose(files)
            }}
          />
          <Button
            variant={missing ? 'primary' : 'ghost'}
            className={missing ? '' : 'mr-auto'}
            disabled={isImporting}
            onClick={() => input.current?.click()}
            data-testid="broadcast-import-choose"
          >
            {t(`broadcast.import.${missing ? 'chooseFiles' : 'otherFiles'}`)}
          </Button>
          {!missing && (
            <>
              <Button variant="secondary" onClick={onClose}>
                {t('broadcast.import.cancel')}
              </Button>
              <Button
                disabled={!ready || isImporting}
                onClick={() => plan && apply(plan)}
                data-testid="broadcast-import-apply"
              >
                {t('broadcast.import.apply')}
              </Button>
            </>
          )}
        </>
      }
    >
      {error ? (
        <p
          role="alert"
          className="text-sm text-danger"
          data-testid="broadcast-import-error"
        >
          {error}
        </p>
      ) : plan ? (
        <ImportPreview plan={plan} />
      ) : missing ? (
        <ImportWhere looked={missing.looked} />
      ) : (
        <p className="text-sm text-fg-hint" role="status">
          {t('broadcast.import.looking')}
        </p>
      )}
    </HostFxDialog>
  )
}
