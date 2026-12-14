import { saveFollowing } from './followingSwitch'
import { mixesChanged } from './mixesChanged'

/** Follow the service again (the console catches up at once) or pause it (nothing is applied). */
export function setFollowing(following: boolean): void {
  saveFollowing(following)
  mixesChanged(following ? 'Following resumed' : 'Following paused')
}
