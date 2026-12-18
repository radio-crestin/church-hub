import { z } from 'zod'

import { addPythonPackages } from '../../analysis/addPythonPackages'
import { analysisPaths } from '../../analysis/analysisPaths'
import { defineTool } from '../../mcp/defineTool'

export const pythonInstallTool = defineTool({
  name: 'python_install',
  description:
    "Install more Python libraries from PyPI into the agents' Python (uv pip install), for analysis the shipped ones don't cover " +
    '(e.g. "madmom" for beat tracking, "essentia", "crepe", "noisereduce", "pedalboard"). They stay installed across app updates and reinstalls, ' +
    'and python_env lists them under added. Names and versions only ("name", "name==1.2", "name[extra]>=2"): no URLs, paths or pip flags. ' +
    'Takes seconds to minutes; Python must be ready (python_env) and installs allowed in Mixing › Setup › AI agents. Never touches the console.',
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
  run: async ({ packages, use }) => {
    const result = await addPythonPackages(packages, use)
    return {
      ...result,
      ...(result.failed.length > 0 && {
        hint: 'A package that fails often needs a compiler or has no wheel for Python 3.12 on this system: look for a pure-Python or binary-wheel alternative.',
      }),
      log: analysisPaths().python.log,
    }
  },
})
