import { z } from 'zod'

import { addPythonPackages } from '../../analysis/addPythonPackages'
import { analysisPaths } from '../../analysis/analysisPaths'
import { defineTool } from '../../mcp/defineTool'
import { requireAdminOrLocalAgent } from '../../mcp/requireAdminOrLocalAgent'

export const pythonInstallTool = defineTool({
  name: 'python_install',
  description:
    "Install more Python libraries from PyPI into the agents' Python (uv pip install), for analysis the shipped ones don't cover " +
    '(e.g. "madmom" for beat tracking, "essentia", "crepe", "noisereduce", "pedalboard"). They stay installed across app updates and reinstalls, ' +
    'and python_env lists them under added. Names and versions only ("name", "name==1.2", "name[extra]>=2"): no URLs, paths or pip flags. ' +
    'Built wheels only: a package that must be compiled from source is refused. Takes seconds to minutes; Python must be ready (python_env) and installs not turned off in Settings › Mixing › Listening and analysis. Never touches the console.',
  input: z.object({
    packages: z
      .array(z.string())
      .min(1)
      .max(10)
      .describe('PyPI requirements, e.g. ["madmom", "noisereduce==3.0.2"]'),
    use: z
      .string()
      .max(200)
      .describe(
        'What you need it for, one line (shown next to it in python_env)',
      ),
  }),
  permission: 'mixing.setup',
  run: async ({ packages, use }, caller) => {
    requireAdminOrLocalAgent(caller, 'install Python libraries')
    const result = await addPythonPackages(packages, use)
    return {
      ...result,
      ...(result.failed.length > 0 && {
        hint: 'Only built wheels install: a package with no wheel for Python 3.12 on this system needs a pure-Python or binary-wheel alternative.',
      }),
      log: analysisPaths().python.log,
    }
  },
})
