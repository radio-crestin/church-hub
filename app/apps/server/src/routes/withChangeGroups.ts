import { maySave } from '../db/writeTurns'
import { withLoggedGroups } from '../service/mixing/changes/log/loggedGroups'
import { CHANGE_GROUPS_HEADER, namedGroups } from '../utils/changeGroupsHeader'

/** Answers a Mixing request, naming on a write's response the change groups it logged. Every Mixing route that writes answers through it. */
export async function withChangeGroups(
  req: Request,
  answer: () => Promise<Response | null>,
): Promise<Response | null> {
  if (!maySave(req.method)) return answer()
  const { answer: response, groups } = await withLoggedGroups(answer)
  if (groups.length > 0) {
    response?.headers.set(CHANGE_GROUPS_HEADER, namedGroups(groups))
  }
  return response
}
