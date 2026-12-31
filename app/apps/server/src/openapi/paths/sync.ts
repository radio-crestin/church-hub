import { SYNC_ENTITY_TYPES } from '../../db/schema/sync'
import {
  PENDING_PREVIEW_DEFAULT,
  PENDING_PREVIEW_MAX,
} from '../../service/sync/pendingPreviewLimit'

const localhostError = {
  description: 'Only accessible from localhost',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' } },
      },
    },
  },
}

/** An error answer of the cloud sync routes. */
const cloudError = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { error: { type: 'string' } } },
    },
  },
})

const syncConfigSchema = {
  type: 'object',
  properties: {
    syncEnabled: { type: 'boolean' },
    pollIntervalMinutes: {
      type: 'integer',
      description: 'How often to poll Drive for remote changes (1-120).',
    },
    lastSyncAt: { type: ['integer', 'null'], description: 'Unix ms' },
    lastError: { type: ['string', 'null'] },
    transport: {
      type: 'string',
      enum: ['drive', 'cloud'],
      description: 'Cloud: the sync service. Drive: the backup option.',
    },
  },
}

const syncUpdateEntrySchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    entityType: { type: 'string', enum: [...SYNC_ENTITY_TYPES] },
    entityUuid: { type: 'string' },
    localId: {
      type: ['integer', 'null'],
      description: 'Local row id after apply (null when removed).',
    },
    changeKind: {
      type: 'string',
      enum: [
        'added',
        'updated',
        'removed',
        'conflict',
        'two_versions',
        'rejected',
      ],
      description:
        'conflict: a local edit lost to a newer one; two_versions: the same part was changed on two devices, the newest shows and the other is kept (`otherVersions`); rejected: a local change the sync service refused (its author lacks the permission), put back as the church has it.',
    },
    title: { type: 'string' },
    sourceDevice: {
      type: ['string', 'null'],
      description: 'Name of the device the change was made on, when known.',
    },
    detail: {
      type: ['string', 'null'],
      description: 'For rejected: the permission the change needed.',
    },
    occurredAt: { type: 'integer', description: 'Unix seconds' },
    seen: { type: 'boolean' },
  },
}

const pendingChangeEntrySchema = {
  type: 'object',
  properties: {
    entityType: { type: 'string', enum: [...SYNC_ENTITY_TYPES] },
    entityUuid: { type: 'string' },
    localId: { type: ['integer', 'null'] },
    title: { type: 'string' },
    queuedAt: { type: 'integer', description: 'Unix seconds' },
  },
}

export const syncPaths: Record<string, Record<string, unknown>> = {
  '/api/sync/library-loading': {
    get: {
      tags: ['Sync'],
      summary: 'What the database still fills in',
      description:
        'Whether the church’s library (a browser’s first sync), the Church Hub song library past its first songs (a guest’s or the demo’s start) and the Bible (its seed) are still arriving behind the pages; the pages say so meanwhile and hear changes as `library_loading` WebSocket events. Always all false on the church PC. Any signed-in user.',
      responses: {
        '200': {
          description: 'What is still loading',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      church: { type: 'boolean' },
                      songs: { type: 'boolean' },
                      bible: { type: 'boolean' },
                      isStuck: {
                        type: 'boolean',
                        description:
                          'The last try got nowhere (no internet); it is tried again by itself.',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '401': { description: 'Not signed in' },
      },
    },
  },
  '/api/sync/status': {
    get: {
      tags: ['Sync'],
      summary: 'Get library sync status',
      description:
        'Aggregated state for the sync settings UI and indicator: whether sync is enabled, Drive connection, last sync time/error, local changes waiting to upload and unreviewed changes applied from other devices. Only accessible from localhost.',
      responses: {
        '200': {
          description: 'Sync status',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      enabled: { type: 'boolean' },
                      transport: { type: 'string', enum: ['drive', 'cloud'] },
                      connected: {
                        type: 'boolean',
                        description:
                          'Cloud: a church on the sync service. Drive: a connected Google account.',
                      },
                      cloud: {
                        type: ['object', 'null'],
                        properties: {
                          churchId: { type: 'string' },
                          serviceUrl: { type: 'string' },
                          seq: {
                            type: 'integer',
                            description: 'Last segment applied here.',
                          },
                          ownerEmail: {
                            type: ['string', 'null'],
                            description:
                              'The Google account owning the church; null for a guest church.',
                          },
                          serverConflict: {
                            type: ['object', 'null'],
                            description:
                              'Another PC holds this church’s token (a restored backup): POST /api/sync/cloud/keep picks one.',
                            properties: {
                              otherPcName: { type: ['string', 'null'] },
                              otherPcLastSeenAt: { type: ['integer', 'null'] },
                            },
                          },
                          profile: {
                            type: ['object', 'null'],
                            description:
                              'The church’s name, city, country and public page address, as its owner set them (PUT /api/sync/cloud/profile); null until named.',
                            properties: {
                              name: { type: 'string' },
                              city: { type: 'string' },
                              country: { type: 'string' },
                              slug: { type: 'string' },
                              pageUrl: { type: 'string' },
                            },
                          },
                        },
                      },
                      ownerSession: {
                        type: ['object', 'null'],
                        description:
                          'The owner signed in on this PC (an hour, in memory).',
                        properties: {
                          email: { type: 'string' },
                          expiresAt: { type: 'integer' },
                          yours: {
                            type: 'boolean',
                            description:
                              'The caller signed in for it (the owner actions are theirs alone)',
                          },
                        },
                      },
                      accountEmail: { type: ['string', 'null'] },
                      pollIntervalMinutes: { type: 'integer' },
                      lastSyncAt: { type: ['integer', 'null'] },
                      lastError: { type: ['string', 'null'] },
                      pendingCount: { type: 'integer' },
                      unseenUpdatesCount: { type: 'integer' },
                      webAppUrl: {
                        type: 'string',
                        description:
                          'The web app churches’ pages are on (<webAppUrl>/<slug>), and its sign-in (<webAppUrl>/present?signin): CHURCH_HUB_PUBLIC_APP_URL, else the hub.',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/sync/config': {
    get: {
      tags: ['Sync'],
      summary: 'Get library sync settings',
      responses: {
        '200': {
          description: 'Current sync configuration',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: syncConfigSchema },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
    put: {
      tags: ['Sync'],
      summary: 'Update library sync settings',
      description:
        'Enables/disables real-time library sync via Google Drive and adjusts the polling interval. Enabling sync immediately starts a first sync cycle in the background. Only accessible from localhost.',
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                syncEnabled: { type: 'boolean' },
                pollIntervalMinutes: {
                  type: 'integer',
                  minimum: 1,
                  maximum: 120,
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Updated sync configuration',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: syncConfigSchema },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/backend/status': {
    get: {
      tags: ['Sync'],
      summary: 'Whether Church Hub’s backend answers',
      description:
        'For the quiet "changes not synced" indicator: since when the cloud sync service and the signaling relay have not answered this computer (null while they do), the last successful sync, the local changes waiting to go out and when the next try is due. Answered from memory, never by calling the backend; everything else in the app works the same while it is down. Changes arrive as the `backend_status` WebSocket event. Only accessible from localhost.',
      responses: {
        '200': {
          description: 'Backend status',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      sync: {
                        type: 'object',
                        properties: {
                          enabled: {
                            type: 'boolean',
                            description: 'Sync is on and connected.',
                          },
                          unreachableSince: {
                            type: ['integer', 'null'],
                            description:
                              'Epoch ms since the sync service stopped answering; null while it answers.',
                          },
                          updateRequired: {
                            type: 'boolean',
                            description:
                              'This version of the app is too old to sync: its changes wait until it is updated.',
                          },
                          waitsForService: {
                            type: 'boolean',
                            description:
                              'Changes wait for the service to end: the first sync after an update reads the whole church again, never during one.',
                          },
                          lastSyncAt: { type: ['integer', 'null'] },
                          pendingCount: {
                            type: 'integer',
                            description: 'Local changes waiting to go out.',
                          },
                          nextRetryAt: {
                            type: ['integer', 'null'],
                            description:
                              'Epoch ms of the next try after failed cycles (15 s, doubling, at most 5 min).',
                          },
                        },
                      },
                      relay: {
                        type: 'object',
                        properties: {
                          enabled: {
                            type: 'boolean',
                            description: 'Remote access is on.',
                          },
                          unreachableSince: {
                            type: ['integer', 'null'],
                            description:
                              'Epoch ms since the signaling relay stopped answering; phones on the church network still connect directly.',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/backend/check': {
    get: {
      tags: ['Sync'],
      summary: 'Whether the backend a sign-in needs answers now',
      description:
        'A 3-second health check of Church Hub’s backend, asked before a sign-in (Church Hub Cloud, YouTube, Google Drive) opens its page there: when it does not answer, the app says so next to the button instead of opening a page that never loads.',
      parameters: [
        {
          name: 'part',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['sync', 'auth'], default: 'auth' },
          description:
            'sync: the church’s sync service (Church Hub Cloud); auth: the backend of the Google sign-ins (YouTube, Drive).',
        },
      ],
      responses: {
        '200': {
          description: 'Whether it answered',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { answers: { type: 'boolean' } },
                  },
                },
              },
            },
          },
        },
        '403': { description: 'Missing settings.view permission' },
      },
    },
  },
  '/api/sync/now': {
    post: {
      tags: ['Sync'],
      summary: 'Run a sync cycle now',
      description:
        "Runs one sync cycle on the configured transport (the cloud sync service, or the shared library file on Google Drive): pulls the church's changes, merges them with the local library (last-writer-wins per item), applies them locally and sends the local edits. While a cycle already runs (the start-up one, the scheduler's), waits for it and then runs its own, so when this answers the local edits made before the call are sent and the church's changes are applied. Only accessible from localhost.",
      responses: {
        '200': {
          description: 'Sync cycle result',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      success: { type: 'boolean' },
                      skipped: {
                        type: 'string',
                        enum: [
                          'disabled',
                          'not_connected',
                          'no_changes',
                          'stopped',
                          'after_service',
                        ],
                      },
                      applied: {
                        type: 'integer',
                        description: 'Remote changes applied locally.',
                      },
                      pushed: {
                        type: 'boolean',
                        description:
                          'True when a new library version was uploaded.',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Sync failed (disabled, not connected, or Drive error)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { error: { type: 'string' } },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/sync/pending': {
    get: {
      tags: ['Sync'],
      summary: 'Summarize local changes waiting to upload',
      description:
        'How many local edits are queued for the next sync cycle, in total and per kind, plus the newest few of them (the "to send from this computer" panel). A first upload queues the whole library, so the list is a short preview, never the whole queue. Deletions are not counted or listed. Only accessible from localhost.',
      parameters: [
        {
          name: 'limit',
          in: 'query',
          schema: {
            type: 'integer',
            minimum: 1,
            maximum: PENDING_PREVIEW_MAX,
            default: PENDING_PREVIEW_DEFAULT,
          },
          description: `How many of the newest changes to list; above ${PENDING_PREVIEW_MAX} it lists ${PENDING_PREVIEW_MAX}.`,
        },
      ],
      responses: {
        '200': {
          description: 'Pending local changes: counts and the newest few',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    required: ['total', 'counts', 'pending'],
                    properties: {
                      total: {
                        type: 'integer',
                        description: 'Every queued change',
                      },
                      counts: {
                        type: 'object',
                        description:
                          'Queued changes per kind; kinds with none are left out',
                        propertyNames: { enum: [...SYNC_ENTITY_TYPES] },
                        additionalProperties: { type: 'integer' },
                      },
                      pending: {
                        type: 'array',
                        description: 'The newest `limit` changes, newest first',
                        items: pendingChangeEntrySchema,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/sync/updates': {
    get: {
      tags: ['Sync'],
      summary: 'List changes applied from other devices',
      description:
        'Feed of library changes synced in from other devices (added / updated / removed / conflict), newest first. Powers the "new version" badges on songs and schedules. Only accessible from localhost.',
      parameters: [
        {
          name: 'unseenOnly',
          in: 'query',
          schema: { type: 'boolean' },
          description: 'Return only entries the user has not reviewed yet.',
        },
      ],
      responses: {
        '200': {
          description: 'Update entries',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      updates: {
                        type: 'array',
                        items: syncUpdateEntrySchema,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/sync/updates/seen': {
    post: {
      tags: ['Sync'],
      summary: 'Mark sync updates as reviewed',
      description:
        'Marks update entries as seen — all of them when no ids are given. Only accessible from localhost.',
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ids: { type: 'array', items: { type: 'integer' } },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Number of entries marked seen',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { markedSeen: { type: 'integer' } },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/sync/cloud': {
    post: {
      tags: ['Sync'],
      summary: 'Connect to cloud sync',
      description:
        'Registers this server on the cloud sync service: as the church of the caller’s Google account while they are signed in here as the owner (/api/sync/cloud/owner/sign-in, whose intent `connect` does both), else as a guest church (churchhub-backend /sync/churches, or CHURCH_HUB_SYNC_URL), keeps its identity, queues the whole library for the first upload, makes cloud the sync transport and starts a first cycle in the background. Google Drive stays available as the backup option. Requires users.edit; from another device only once someone is signed in to Church Hub Cloud on the church computer, as a guest church and never with a serviceUrl.',
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                serviceUrl: {
                  type: 'string',
                  description:
                    'A self-hosted sync service; default: the Church Hub one.',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Connected',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      churchId: { type: 'string' },
                      readUrl: {
                        type: 'string',
                        description:
                          'Unlisted bucket path the whole library is read from; told to this computer only.',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
        '409': cloudError('Already connected'),
        '502': cloudError('The sync service refused or failed'),
      },
    },
    delete: {
      tags: ['Sync'],
      summary: 'Disconnect from cloud sync',
      description:
        'Forgets the church and the central versions, and goes back to the Drive transport, disabled. The church stays on the service. Only accessible from localhost.',
      responses: {
        '200': {
          description: 'Disconnected',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      connected: { type: 'boolean', const: false },
                    },
                  },
                },
              },
            },
          },
        },
        '403': localhostError,
      },
    },
  },
  '/api/sync/cloud/connection': {
    get: {
      tags: ['Sync'],
      summary: 'What making a link needs to know of Church Hub Cloud',
      description:
        'Whether the church is on Church Hub Cloud (a link that works from anywhere needs it), whether someone is signed in to it on the church computer (as the owner, or for its backups), and whether the caller may connect it: with users.edit, on the church computer, or on any device once someone is signed in there. Names no account. Requires users.view.',
      responses: {
        '200': {
          description: 'The connection',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      connected: { type: 'boolean' },
                      signedIn: { type: 'boolean' },
                      canConnect: { type: 'boolean' },
                    },
                  },
                },
              },
            },
          },
        },
        '403': cloudError('Missing users.view'),
      },
    },
  },
  '/api/sync/cloud/device': {
    get: {
      tags: ['Sync'],
      summary: 'This server’s own cloud sync device',
      description:
        'The device this server syncs as, as the sync service sees it: the church PC’s server device, or, on the web app, the browser’s own, with whether a Church Hub super admin opened it and when its token expires. Any signed-in user.',
      responses: {
        '200': {
          description: 'The device',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      churchId: { type: 'string' },
                      deviceId: { type: 'string' },
                      isServer: { type: 'boolean' },
                      isAdmin: { type: 'boolean' },
                      expiresAt: { type: 'integer', nullable: true },
                    },
                  },
                },
              },
            },
          },
        },
        '409': cloudError('Not connected to cloud sync'),
        '502': cloudError('The sync service refused or failed'),
      },
    },
  },
  '/api/sync/cloud/devices': {
    get: {
      tags: ['Sync'],
      summary: 'List cloud sync devices',
      description:
        'The church’s devices on the sync service, newest first, revoked ones included (never their tokens). Requires users.edit.',
      responses: {
        '200': {
          description: 'The devices',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        name: { type: 'string' },
                        userId: { type: 'integer', nullable: true },
                        isServer: { type: 'boolean' },
                        createdAt: { type: 'integer' },
                        revokedAt: { type: 'integer', nullable: true },
                        lastSeenAt: {
                          type: 'integer',
                          nullable: true,
                          description:
                            'Unix seconds it last called the sync service (to ten minutes); null: not yet, or an older service.',
                        },
                        expiresAt: {
                          type: 'integer',
                          nullable: true,
                          description:
                            'Unix seconds its token expires (a Church Hub admin’s device); null: never.',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '403': cloudError('Requires users.edit'),
        '409': cloudError('Not connected to cloud sync'),
        '502': cloudError('The sync service refused or failed'),
      },
    },
    post: {
      tags: ['Sync'],
      summary: 'Add a cloud sync device',
      description:
        'Mints a device token on the sync service for one of this server’s users: the device reads the church path and writes with that user’s permissions (the join link of T-168 carries it). The roles and users are mirrored to the service first. Requires users.edit.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                userId: { type: 'integer' },
                name: { type: 'string' },
              },
              required: ['userId', 'name'],
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'The device and its token (shown once)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      deviceId: { type: 'string' },
                      token: { type: 'string' },
                      churchId: { type: 'string' },
                      readUrl: {
                        type: 'string',
                        description:
                          'The church’s own read path; told to this computer only.',
                      },
                      joinUrl: {
                        type: 'string',
                        description:
                          'The link the device opens to join (CHURCH_HUB_PUBLIC_APP_URL): <public app>/<slug>/join#t=<token>[&s=<sync service>], the church’s address and the device token alone (`s` only off the hub’s service). From an older sync service, which names no address: <public app>/join#c=<churchId>-<pathSecret>&t=<token>[&p=<remote access room>]&s=<sync service>, `s` always, since a long link without it reads as the legacy backend. Both end in `&ck=<chat keys>`: the church’s chat keys (GET /api/chat/keys), in the fragment, which never reaches a server.',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': cloudError('userId and name are required'),
        '403': cloudError(
          'Requires users.edit, and a user holding no permission the caller lacks (not_allowed)',
        ),
        '409': cloudError('Not connected to cloud sync'),
        '502': cloudError('The sync service refused or failed'),
      },
    },
  },
  '/api/sync/cloud/devices/{deviceId}': {
    delete: {
      tags: ['Sync'],
      summary: 'Revoke a cloud sync device',
      description:
        'The service refuses the device’s writes from now on and moves the church to a new secret read path, which this server keeps at once. Requires users.edit.',
      parameters: [
        {
          name: 'deviceId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': {
          description:
            'Revoked; the church’s new read path (told to this computer only)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { readUrl: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
        '403': cloudError('Requires users.edit'),
        '409': cloudError('Not connected to cloud sync'),
        '502': cloudError('The sync service refused or failed'),
      },
    },
  },
}
