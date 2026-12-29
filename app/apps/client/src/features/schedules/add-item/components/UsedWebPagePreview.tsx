import { useTriedWebPage } from '~/features/presentation/web-page'
import { WebPagePreview } from './WebPagePreview'

/** A page used before, as it is now. */
export function UsedWebPagePreview({ address }: { address: string }) {
  return <WebPagePreview trial={useTriedWebPage(address)} />
}
