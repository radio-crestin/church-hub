import { channelNamesNow } from '../../../recordings/recorder/channelNamesNow'

/** What people call the inputs the headphones come back on: "Solo L", "Phones", "Loop", "Căști". */
const LOOP_NAME = /\b(solo|pfl|loop|phones|headphones|c[aă][sșş]ti)\b/iu

/** The channels whose names say the phones may come back on them; solo_loop_find tells for sure. */
export const loopLookalikes = (): { channel: number; name: string }[] =>
  Object.entries(channelNamesNow())
    .filter(([, name]) => LOOP_NAME.test(name))
    .map(([channel, name]) => ({ channel: Number(channel), name }))
