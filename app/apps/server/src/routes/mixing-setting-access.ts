import type { CheckPermission } from '../middleware/route-permissions'
import { type MixParam, settingAccess } from '../service/mixing'

/** A request that confirms what needs a person's confirmation (`confirm: true`). */
export const isConfirmed = (body: unknown) =>
  typeof body === 'object' &&
  body !== null &&
  (body as Record<string, unknown>).confirm === true

/**
 * Checks the parameters a request writes beyond its route's permission:
 * anything outside the mix families (settingAccess) needs `mixing.setup`,
 * and routing, outputs, preamp gain and 48 V also `confirm: true`. Null when
 * allowed, else the refusal (403, or 409 `confirm_required`).
 */
export function refuseSettings(
  params: MixParam[],
  checkPermission: CheckPermission,
  confirmed: boolean,
): Response | null {
  const needs = new Set(params.map(settingAccess))
  needs.delete('mix')
  if (needs.size === 0) return null
  const refused = checkPermission('mixing.setup')
  if (refused) return refused
  if (needs.has('confirm') && !confirmed) {
    return Response.json(
      {
        error: 'Routing, outputs, preamp gain and 48 V need `confirm: true`',
        code: 'confirm_required',
      },
      { status: 409 },
    )
  }
  return null
}
