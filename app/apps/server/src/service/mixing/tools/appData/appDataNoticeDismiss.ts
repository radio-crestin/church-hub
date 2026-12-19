import { z } from 'zod'

import { dismissDataNotice } from '../../../data-notice'
import { defineTool } from '../../mcp/defineTool'
import { requireAdmin } from '../../mcp/requireAdmin'

export const appDataNoticeDismissTool = defineTool({
  name: 'app_data_notice_dismiss',
  description:
    "Hide the notice about what happened to Church Hub's data at startup (an older version opened data a newer one saved; `notice` in data_backup_list), once the administrator has read it. The copy of the newer data it names stays. Only an administrator in the app.",
  input: z.object({}),
  permission: 'mixing.control',
  run: async (_input, caller) => {
    requireAdmin(caller, 'dismiss the data notice')
    dismissDataNotice()
    return { dismissed: true }
  },
})
