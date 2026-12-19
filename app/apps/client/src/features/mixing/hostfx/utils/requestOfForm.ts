import type { SlotForm } from './slotForm'
import type { HostFxRequest } from '../types'

/** The request a form asks the server to plan. */
export function requestOfForm(form: SlotForm): HostFxRequest {
  const name = form.name.trim()
  if (form.kind === 'insert')
    return { kind: 'insert', name, channel: form.channel }
  const [what, n] = form.source.split(':')
  const source = what === 'fx' ? { fxSend: Number(n) } : { bus: Number(n) }
  if (form.returnTo === 'aux')
    return { kind: 'send', name, ...source, returnTo: 'aux' }
  if (form.returnTo.startsWith('fxreturn:')) {
    const number = Number(form.returnTo.split(':')[1])
    return {
      kind: 'send',
      name,
      ...source,
      returnTo: { kind: 'fxreturn', number },
    }
  }
  return {
    kind: 'send',
    name,
    ...source,
    returnTo: Number(form.returnTo),
    stereo: form.stereo,
  }
}
