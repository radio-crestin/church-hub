import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listPendingRestores } from '../../routing/listPendingRestores'

export const usbRoutingPendingTool = defineTool({
  name: 'usb_routing_pending',
  description:
    'Routing Church Hub changed for a recording or a playback and has not put back yet, per console: what each address was before, and why it was changed. ' +
    'fromEarlierRun: Church Hub stopped (crashed or was closed) before putting it back: offer the user to restore it (usb_routing_restore).',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => ({ pending: listPendingRestores() }),
})
