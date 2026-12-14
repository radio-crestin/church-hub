import { useTranslation } from 'react-i18next'

import { TryDemoMixerButton } from './TryDemoMixerButton'

/** A quiet way to the demo mixer, under the ways to a real one; its button goes under the line on a phone. */
export function DemoMixerOption() {
  const { t } = useTranslation('mixing')

  return (
    <div
      data-testid="mixing-demo-option"
      className="flex min-h-10 flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border border-line bg-panel py-1 pl-3 pr-1 text-sm text-fg-label"
    >
      <p className="min-w-0 flex-1 basis-64 py-1">{t('setup.demo.offer')}</p>
      <TryDemoMixerButton testId="mixing-try-demo" />
    </div>
  )
}
