import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'

/** uv keeps its CPython and its cache in the env's folder, apart from any Python the person has. */
export function uvEnv(): NodeJS.ProcessEnv {
  const { root, interpreters } = analysisPaths().python
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    UV_PYTHON_INSTALL_DIR: interpreters,
    UV_CACHE_DIR: join(root, 'cache'),
    UV_PYTHON_PREFERENCE: 'only-managed',
  }
  delete env.VIRTUAL_ENV
  return env
}
