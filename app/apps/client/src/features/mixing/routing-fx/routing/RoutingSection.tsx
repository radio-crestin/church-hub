import { Cable } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page'
import { WingRouting } from './WingRouting'
import { XairRouting } from './XairRouting'
import { useMixerTraits } from '../../hooks/useMixerTraits'

/** In/Out: what each of the console's outs carries, on a mixer that patches them one by one. */
export function RoutingSection() {
  const { t } = useTranslation('mixing')
  const traits = useMixerTraits()
  if (!traits?.outputs) {
    return (
      <EmptyState
        icon={Cable}
        title={t('routingFx.routing.onlyXair')}
        panel
        testId="mixing-routing-not-xair"
      />
    )
  }
  return traits.family === 'wing' ? <WingRouting /> : <XairRouting />
}
