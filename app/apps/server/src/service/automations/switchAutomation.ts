import type { Access } from './access'
import { automationsChanged } from './automationsChanged'
import { mayChange } from './list/mayUse'
import { providerOf } from './providers'

/** Turns an automation on or off, for someone who may; says why not otherwise. */
export async function switchAutomation(
  key: string,
  enabled: boolean,
  access: Access,
): Promise<'switched' | 'forbidden' | 'missing'> {
  const provider = providerOf(key)
  if (!provider) return 'missing'
  if (!mayChange(provider, access)) return 'forbidden'
  const drafts = await provider.list()
  const listed = drafts.some((draft) => draft.key === key)
  if (!listed && (enabled || !provider.mayComeLater?.(key))) return 'missing'
  await provider.setEnabled(key, enabled)
  automationsChanged()
  return 'switched'
}
