import { DEFAULT_ACCOUNTS } from '@church-hub/permissions'

export const userSchemas = {
  CurrentUser: {
    type: 'object',
    description:
      'The currently authenticated user and their effective permissions',
    properties: {
      id: { type: 'integer', description: '0 for system-token sessions' },
      name: { type: 'string' },
      email: {
        type: ['string', 'null'],
        description:
          "The signed-in user's own linked Google email, or null. Absent for system-token sessions.",
      },
      isApp: {
        type: 'boolean',
        description: 'True for super-admin / system sessions (full access)',
      },
      permissions: {
        type: 'array',
        items: { type: 'string' },
      },
      needsNewCode: {
        type: 'boolean',
        description:
          'True on a device signed in by what others may have copied (docs/direct-link.md): it opens no terminal and manages no people or codes',
      },
    },
  },
  UserWithPermissions: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      name: { type: 'string' },
      token: { type: 'string' },
      isActive: { type: 'boolean' },
      isSuperAdmin: { type: 'boolean' },
      hasPassword: {
        type: 'boolean',
        description: 'Whether a login password is set (hash never exposed)',
      },
      email: {
        type: ['string', 'null'],
        description: 'The Google account for the web app’s sign-in',
      },
      roleId: { type: ['integer', 'null'] },
      roleName: { type: ['string', 'null'] },
      defaultAccount: {
        type: ['string', 'null'],
        enum: [...DEFAULT_ACCOUNTS.map(({ key }) => key), null],
        description:
          'The default account it is (the same on every install), or null',
      },
      lastUsedAt: { type: ['integer', 'null'] },
      createdAt: { type: 'integer' },
      updatedAt: { type: 'integer' },
      permissions: { type: 'array', items: { type: 'string' } },
    },
  },
}
