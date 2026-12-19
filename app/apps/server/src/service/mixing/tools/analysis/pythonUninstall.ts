import { z } from 'zod'

import { readAddedPackages } from '../../analysis/readAddedPackages'
import { removePythonPackage } from '../../analysis/removePythonPackage'
import { defineTool } from '../../mcp/defineTool'

export const pythonUninstallTool = defineTool({
  name: 'python_uninstall',
  description:
    'Remove a library added with python_install (the shipped ones stay).',
  input: z.object({
    package: z
      .string()
      .describe('Its name, as python_env lists it under added'),
  }),
  permission: 'mixing.setup',
  run: async ({ package: name }) => ({
    removed: await removePythonPackage(name),
    added: readAddedPackages().map((a) => a.spec),
  }),
})
