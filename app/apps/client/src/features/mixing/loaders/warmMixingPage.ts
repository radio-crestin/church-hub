import { hasChurchPc } from '~/features/app-runtime'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import { warmConsole } from './warmConsole'

/**
 * Every text the page may draw later, not only on its first screen: an
 * agent's question, and the effects' names a change row or proposal shows.
 * Loaded only when first drawn, they would suspend the whole page (it
 * blinks out and a held fader loses its keys).
 */
const MIXING_NAMESPACES = ['mixing', 'questionUi', 'hostFxCatalog']

/** Mixing's first screen: its texts (not the shell's) and the console. */
export function warmMixingPage(): Promise<void> {
  return warmFirstScreen([
    i18n.loadNamespaces(MIXING_NAMESPACES),
    ...(hasChurchPc() ? [warmConsole()] : []),
  ])
}
