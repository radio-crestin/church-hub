import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:signal-page')

interface SignalOwnFileProps {
  ownName: string | null
  onFile: (file: File) => Promise<void>
  onBack: () => void
}

/** "Play a file from this phone": the person's own recording instead of the test signal. */
export function SignalOwnFile({ ownName, onFile, onBack }: SignalOwnFileProps) {
  const { t } = useTranslation('mixing')
  const input = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="h-11 rounded-lg bg-field px-4 text-sm font-medium text-fg"
      >
        {ownName ? t('signal.anotherFile') : t('signal.ownFile')}
      </button>
      {ownName && (
        <button
          type="button"
          onClick={onBack}
          className="h-11 rounded-lg px-3 text-sm font-medium text-fg-label"
        >
          {t('signal.useSignal')}
        </button>
      )}
      <span className="min-w-0 truncate text-sm text-fg-hint">
        {failed ? t('signal.cantPlayFile') : ownName}
      </span>
      <input
        ref={input}
        type="file"
        accept="audio/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (!file) return
          setFailed(false)
          onFile(file).catch((error) => {
            logger.warn('A file from the phone did not play', error)
            setFailed(true)
          })
        }}
      />
    </div>
  )
}
