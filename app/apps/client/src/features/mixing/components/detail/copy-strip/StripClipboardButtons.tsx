import { ClipboardPaste, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useStripClipboard } from './useStripClipboard'
import { BarButton } from '../../workspace/BarButton'

/** Copy and Paste for the selected strip, in the control bar. */
export function StripClipboardButtons() {
  const { t } = useTranslation('mixing')
  const { copy, paste, dialog } = useStripClipboard()
  return (
    <>
      <BarButton
        icon={Copy}
        tooltip={copy.info}
        disabled={copy.disabled}
        onClick={copy.run}
        testId="mixing-copy"
      >
        {t('detail.copy.copy')}
      </BarButton>
      <BarButton
        icon={ClipboardPaste}
        tooltip={paste.info}
        disabled={paste.disabled}
        onClick={paste.run}
        testId="mixing-paste"
      >
        {t('detail.copy.paste')}
      </BarButton>
      {dialog}
    </>
  )
}
