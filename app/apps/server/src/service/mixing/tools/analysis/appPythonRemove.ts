import { z } from 'zod'

import { readAnalysisSettings } from '../../analysis/readAnalysisSettings'
import { removePythonEnv } from '../../analysis/removePythonEnv'
import { defineTool } from '../../mcp/defineTool'

export const appPythonRemoveTool = defineTool({
  name: 'app_python_remove',
  description:
    "Remove the agents' Python from this computer to free its space (it installs again at the next start when allowed with auto-install on). " +
    'The libraries agents added are remembered.',
  input: z.object({}),
  permission: 'mixing.setup',
  run: () => ({ removed: removePythonEnv(), ...readAnalysisSettings() }),
})
