const statusResponse = {
  description: 'Whether this computer is reachable on the church network',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          data: {
            type: 'object',
            properties: {
              on: {
                type: 'boolean',
                description:
                  'Whether the server listens on the local network (off on a new install until the first link is made)',
              },
              blocked: {
                type: 'boolean',
                nullable: true,
                description:
                  "Whether the OS keeps devices on the network out: macOS's Local Network permission denied, or a Windows firewall rule blocking Church Hub. Null when it can't be told: the firewall's rules can't be read, or the OS's question isn't answered yet",
              },
              platform: {
                type: 'string',
                description:
                  "This computer's OS (Node's process.platform: darwin, win32, linux), for where to allow it",
              },
            },
          },
        },
      },
    },
  },
}

const forbidden = {
  description: 'Needs users.edit, control_room.control or chat.manage',
}

export const lanAccessPaths = {
  '/api/network/lan-access': {
    get: {
      tags: ['Network'],
      summary: 'Get LAN access',
      description:
        'Whether phones and screens on the church network can reach this computer, and whether the OS blocks them.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: { '200': statusResponse, '403': forbidden },
    },
    post: {
      tags: ['Network'],
      summary: 'Turn LAN access on',
      description:
        'Opens the server to the church network when the first link for another device is made. On macOS this is when the OS asks for its Local Network permission; the answer is pending, so read the status again later. Stays on after a restart.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: { '200': statusResponse, '403': forbidden },
    },
  },
}
