import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { reconnectToChurchPc } from '../service/reconnectToChurchPc'

type Attempt = 'idle' | 'connecting' | 'failed'

interface ReconnectToPcProps {
  size: 'sm' | 'lg'
  className?: string
}

/** Looks for the church computer when pressed: the app starts over on it, or this says it is still off. */
export function ReconnectToPc({ size, className = '' }: ReconnectToPcProps) {
  const { t } = useTranslation('common')
  const [attempt, setAttempt] = useState<Attempt>('idle')

  const reconnect = async () => {
    setAttempt('connecting')
    if (!(await reconnectToChurchPc())) setAttempt('failed')
  }

  return (
    <>
      <Button
        size={size}
        className={className}
        onClick={reconnect}
        disabled={attempt === 'connecting'}
      >
        <RefreshCw
          className={`h-4 w-4 ${attempt === 'connecting' ? 'animate-spin motion-reduce:animate-none' : ''}`}
          strokeWidth={1.5}
        />
        {t(
          attempt === 'connecting'
            ? 'churchPc.connecting'
            : 'churchPc.reconnect',
        )}
      </Button>
      <p role="status" className="min-h-5 text-sm text-fg-hint empty:hidden">
        {attempt === 'failed' ? t('churchPc.stillOff') : ''}
      </p>
    </>
  )
}
