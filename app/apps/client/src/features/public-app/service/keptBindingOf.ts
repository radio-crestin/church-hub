import { type ChurchBinding, listChurchBindings } from './churchBinding'
import { churchMatchOf, type PublicChurch } from './churchPage'

/** This browser's binding to a church, found by its page's churchMatch (any address it had). */
export async function keptBindingOf(
  church: PublicChurch,
): Promise<ChurchBinding | null> {
  for (const binding of listChurchBindings()) {
    if ((await churchMatchOf(binding.churchId)) === church.churchMatch) {
      return binding
    }
  }
  return null
}
