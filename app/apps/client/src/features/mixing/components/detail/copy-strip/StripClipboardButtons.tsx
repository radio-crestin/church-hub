import { ClipboardPaste, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useStripClipboard } from './useStripClipboard'

/** Copy and Paste for the selected strip, in the control bar. */
export function StripClipboardButtons() {
  const { t } = useTranslation('mixing')
  const { copy, paste, dialog } = useStripClipboard()
  return (
    <div className="flex shrink-0 items-center">
      <Button
        variant="ghost"
        size="sm"
        disabled={copy.disabled}
        onClick={copy.run}
        data-tooltip={copy.info}
        data-testid="mixing-copy"
        className="gap-1.5! px-2!"
      >
        <Copy
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4 max-[90rem]:hidden"
        />
        {t('detail.copy.copy')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={paste.disabled}
        onClick={paste.run}
        data-tooltip={paste.info}
        data-testid="mixing-paste"
        className="gap-1.5! px-2!"
      >
        <ClipboardPaste
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4 max-[90rem]:hidden"
        />
        {t('detail.copy.paste')}
      </Button>
      {dialog}
    </div>
  )
}
