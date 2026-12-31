/**
 * OpenAPI 3.1 document of the cloud sync service (served at
 * /sync/openapi.json, rendered by Scalar at /sync/docs).
 */
import { cdnOpenApiPaths } from '../cdn/cdnOpenApi'
import {
  churchProfileOpenApiPaths,
  churchProfileSchemas,
} from '../churchProfile/churchProfileOpenApi'
import { libraryOpenApiPaths } from '../library/libraryOpenApi'
import { liveOpenApiPaths, liveSchemas } from '../live/liveOpenApi'
import { chatOpenApiPaths, chatSchemas } from '../chat/chatOpenApi'
import { screenLinksOpenApiPaths } from '../screenLinks/screenLinksOpenApi'
import { churchVideosOpenApiPaths } from '../churchVideos/churchVideosOpenApi'
import { songLinksOpenApiPaths } from '../songLinks/songLinksOpenApi'
import { feedbackOpenApiPaths } from '../feedback/feedbackOpenApi'
import { adminOpenApiPaths } from '../admin/adminOpenApi'
import { signInOpenApiPaths } from '../accounts/signInOpenApi'
import { accountOpenApiPaths } from './account/accountOpenApi'
import { appleOpenApiPaths } from './apple/appleOpenApi'
import { deviceAccountSchema } from './deviceAccount'
import { sharedScreenMediaOpenApiPaths } from '../sharedScreens/sharedScreenMediaOpenApi'
import { biblesOpenApiPaths } from './bibles/biblesOpenApi'
import { mediaOpenApiPaths } from './media/mediaOpenApi'
import { memberOpenApiPaths } from './members/memberOpenApi'
import { installationHeaders, ownerOpenApiPaths } from './owner/ownerOpenApi'
import { readOpenApiPaths } from './read/readOpenApi'
import { ENTITY_TYPES } from './types'

const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const churchId = {
  name: 'churchId',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}

const location = {
  type: 'object',
  properties: {
    pathSecret: { type: 'string', description: 'For the church PC only: 256-bit secret, base64url' },
    readUrl: {
      type: 'string',
      description:
        'Where this caller reads the church: GET <readUrl>/head.json, then the snapshot and segments it lists. The church PC’s: the bucket’s churches/<churchId>-<pathSecret>. Any other device’s: its own address on this service (/sync/read/…), cut to its user’s rights, which stops with the device.',
    },
  },
  required: ['readUrl'],
}

/** The church as a device sees it: its name and its address on the web app. */
const churchOfDevice = {
  type: 'object',
  description:
    'The church’s name as its owner set it (null until named), and its address: the web app runs under /<slug>/ and follows a rename. Before it is named, the address is a slug from its PC’s name (e.g. iosif-laptop): unlisted, it has no public page and no search finds it.',
  properties: {
    name: { type: ['string', 'null'] },
    slug: { type: 'string' },
  },
}

/** Where the church PC answers over WebRTC, as the PC last said. */
const pcRoom = {
  type: ['object', 'null'],
  description:
    'The church PC’s remote access room and relay, as the PC last said (null: remote access off). Absent when the PC never said (an older version): a device keeps the room its join link carried.',
  properties: {
    room: { type: 'string' },
    relayUrl: { type: 'string' },
  },
}

const unauthorized = error(
  'Missing, invalid or revoked token (code unauthorized)'
)
const forbidden = error('The token’s user lacks users.edit (code forbidden)')
const notConfigured = error('Cloud sync is not configured on this server')

export const syncOpenApi = {
  openapi: '3.1.0',
  info: {
    title: 'Church Hub cloud sync',
    version: '1.0.0',
    description:
      'The one writer of every church’s synced library (docs/design/cloud-sync-and-shared-library.md §3-5). Every write is authenticated by a device token, authorized against the user’s permissions and versioned, then published to an S3-compatible bucket as one segment. The church PC reads the public, unlisted bucket path directly; every other device reads here, at an address of its own (/sync/read/…), what its user may. Request bodies may be sent with Content-Encoding: gzip (every /sync answer carries Accept-Encoding: gzip, RFC 7694); they are decompressed as they arrive and capped on their decompressed size (8 MB, or the route’s own: 32 MB for a library manifest, 16 MB for a submission): 413 too_large past it, 415 unsupported_encoding for another encoding.',
  },
  components: {
    securitySchemes: {
      deviceToken: {
        type: 'http',
        scheme: 'bearer',
        description:
          'A device token (chs_…): the church server’s from registration, or a device’s from POST devices.',
      },
      publishToken: {
        type: 'http',
        scheme: 'bearer',
        description:
          'LIBRARY_PUBLISH_TOKEN: the build that publishes the libraries Church Hub manages.',
      },
      webSession: {
        type: 'apiKey',
        in: 'cookie',
        name: '__Secure-church-hub.session_token',
        description:
          'The sign-in better-auth keeps in this browser (with its encrypted __Secure-church-hub.session_data): HttpOnly, Secure, SameSite=Lax, sent only to this base’s routes (`/api` on the hub); 30 days from the sign-in, 12 hours for a super admin (a Google sign-in on the allowlist), never extended; it ends on sign-out or the account’s deletion, in every browser. On the member routes it only mints member tickets (POST /sync/member/session/refresh), sent with an Origin of an allowed web app or this service.',
      },
      adminSession: {
        type: 'apiKey',
        in: 'cookie',
        name: '__Secure-chadmin',
        description:
          'The admin panel’s session (GET /admin/sign-in, then /admin/finish): an hour, HttpOnly, Secure, SameSite=Strict, sent only to the panel’s path. Changing calls also send its CSRF token (X-CSRF-Token, from GET /admin/api/session) from the panel’s own pages (Sec-Fetch-Site same-origin, a Referer under the panel).',
      },
      adminTicket: {
        type: 'http',
        scheme: 'bearer',
        description:
          'A Church Hub super admin’s ticket (cha_…) from the web app’s Google sign-in (adminTicket), valid one hour, for an account on the admin allowlist.',
      },
      ownerTicket: {
        type: 'http',
        scheme: 'bearer',
        description:
          'An owner ticket (cho_…) from the Google sign-in (/sync/owner/sign-in), valid one hour: the owner’s proof.',
      },
      memberTicket: {
        type: 'http',
        scheme: 'bearer',
        description:
          'A member ticket (chm_…, a super admin’s chma_…) the web app’s kept sign-in renews (POST /sync/member/session/refresh), valid one hour at most: the member routes (/sync/member/*) only.',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: {
            type: 'string',
            enum: [
              'invalid_request',
              'unauthorized',
              'forbidden',
              'conflict',
              'not_found',
              'unknown_user',
              'server_device',
              'too_large',
              'unsupported_encoding',
              'rate_limited',
              'busy',
              'not_configured',
              'internal',
              'server_in_use',
              'already_owned',
              'not_owner',
              'not_offered',
              'owner_unauthorized',
              'invalid_slug',
              'reserved_slug',
              'slug_taken',
              'not_named',
              'not_member',
              'not_admin',
              'no_super_admin',
              'admin_device',
              'too_many_churches',
              'no_session',
              'forbidden_origin',
              'pc_live',
              'not_available',
              'too_many_peers',
              'no_such_peer',
            ],
          },
        },
        required: ['error', 'code'],
      },
      Location: location,
      ObjectRef: {
        type: 'object',
        description: 'A snapshot or log segment, as head.json lists it.',
        properties: {
          seq: { type: 'integer' },
          key: { type: 'string', description: 'Relative to the church’s read prefix' },
        },
        required: ['seq', 'key'],
      },
      ...churchProfileSchemas,
      ...liveSchemas,
      ...chatSchemas,
      Change: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: [...ENTITY_TYPES] },
          uuid: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' },
          op: { type: 'string', enum: ['upsert', 'delete'] },
          baseVersion: {
            type: 'integer',
            minimum: 0,
            description: 'The version the client last saw; 0 for a new row.',
          },
          author: {
            type: ['string', 'null'],
            description:
              'The church server’s only: the user (uuid) who made the change; null: the server itself. A phone’s changes are its own user’s.',
          },
          data: {
            type: 'object',
            description:
              'For upserts: the whole aggregate, in the app’s LibraryFile shape, with the same uuid.',
          },
          deletedAt: {
            type: 'integer',
            description: 'For deletes: unix seconds.',
          },
        },
        required: ['type', 'uuid', 'op', 'baseVersion'],
      },
    },
  },
  paths: {
    '/sync/churches': {
      post: {
        summary: 'Register a church server',
        description:
          'Creates a church with a fresh path secret and an empty head.json, and returns the church server’s token (shown once). With an owner ticket, that Google account owns it; without, it is a guest church (claim it later). Rate limited per IP.',
        parameters: installationHeaders,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', description: 'The server’s name' },
                  ownerTicket: {
                    type: 'string',
                    description: 'From the Google sign-in: the owner.',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Registered',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    churchId: { type: 'string' },
                    ...location.properties,
                    deviceId: { type: 'string' },
                    serverToken: { type: 'string' },
                    ownerEmail: { type: ['string', 'null'] },
                  },
                },
              },
            },
          },
          '429': error('Too many registrations from this address'),
          '503': notConfigured,
        },
      },
    },
    '/sync/churches/{churchId}/path': {
      get: {
        summary: 'Where the church is read from now',
        description:
          'Any valid token of the church. Used after a path rotation, when the old head.json is gone, and by the church PC to check in now and then (it learns the owner, and whether another PC holds its token).',
        security: [{ deviceToken: [] }],
        parameters: [churchId, ...installationHeaders],
        responses: {
          '200': {
            description: 'The current read location, and the owner',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    ...location.properties,
                    ownerEmail: {
                      type: ['string', 'null'],
                      description: 'The owner’s email, for the church PC only (null for other devices)',
                    },
                  },
                },
              },
            },
          },
          '401': unauthorized,
          '409': error('Another PC holds the server token (server_in_use)'),
        },
      },
    },
    '/sync/churches/{churchId}/device': {
      get: {
        summary: 'The device behind a token',
        description:
          'Any valid token of the church: its device and the user it writes as (null for the church server), and whether a Church Hub super admin opened it (isAdmin), with when its token expires. The church PC asks it with a phone\'s token before letting the phone in over WebRTC.',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        responses: {
          '200': {
            description: 'The device and its user',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    deviceId: { type: 'string' },
                    userId: { type: ['string', 'null'] },
                    isServer: { type: 'boolean' },
                    isAdmin: { type: 'boolean' },
                    expiresAt: {
                      type: ['integer', 'null'],
                      description: 'Unix seconds its token expires (an admin\'s device); null: never',
                    },
                    church: churchOfDevice,
                    pc: pcRoom,
                    account: deviceAccountSchema,
                  },
                },
              },
            },
          },
          '401': unauthorized,
        },
      },
    },
    '/sync/churches/by-slug/{slug}/device': {
      get: {
        summary: 'The device behind a token, by the church’s address',
        description:
          'What GET /sync/churches/{churchId}/device answers, plus the church’s id and read URL, for a device that knows only its church’s address and its token: a short join link (`<web app>/<slug>/join#t=<token>`). Any slug of the church leads there: its page’s, an old one, or the one from its PC’s name. An unknown address is refused like a bad token (401). Rate limited per IP like the public pages (429).',
        security: [{ deviceToken: [] }],
        parameters: [
          {
            name: 'slug',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': {
            description: 'The church, the device and its user',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    churchId: { type: 'string' },
                    readUrl: { type: 'string', description: 'Where the church is read now' },
                    deviceId: { type: 'string' },
                    userId: { type: ['string', 'null'] },
                    isServer: { type: 'boolean' },
                    isAdmin: { type: 'boolean' },
                    expiresAt: { type: ['integer', 'null'] },
                    church: churchOfDevice,
                    pc: pcRoom,
                    account: deviceAccountSchema,
                  },
                },
              },
            },
          },
          '401': unauthorized,
          '429': error('Too many requests from this address (code rate_limited)'),
        },
      },
    },
    '/sync/device': {
      get: {
        summary: 'The device behind a token, by the token alone',
        description:
          'What GET /sync/churches/by-slug/{slug}/device answers, for a device that knows only its token: a phone that joined before the app kept its church (v0.1.118). A device made before the service kept which church its token is of is found once its church’s PC said its room again (PUT /sync/churches/{churchId}/pc-room, once a start); until then it is refused like a bad token (401). Rate limited per IP like the public pages (429).',
        security: [{ deviceToken: [] }],
        responses: {
          '200': {
            description: 'The church, the device and its user',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    churchId: { type: 'string' },
                    readUrl: { type: 'string', description: 'Where the church is read now' },
                    deviceId: { type: 'string' },
                    userId: { type: ['string', 'null'] },
                    isServer: { type: 'boolean' },
                    isAdmin: { type: 'boolean' },
                    expiresAt: { type: ['integer', 'null'] },
                    church: churchOfDevice,
                    pc: pcRoom,
                    account: deviceAccountSchema,
                  },
                },
              },
            },
          },
          '401': unauthorized,
          '429': error('Too many requests from this address (code rate_limited)'),
        },
      },
    },
    '/sync/churches/{churchId}/pc-room': {
      put: {
        summary: 'Where the church PC answers',
        description:
          'The church PC’s remote access room and its signaling relay (room null: remote access off), kept for its devices to read on every start (GET …/device) instead of from the join link they opened. Written only when it changed. Answers with the church’s address too (given now if it had none), which the PC puts in the links it makes (`/<slug>/watch`). The church PC’s token only (403 otherwise).',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  room: { type: ['string', 'null'], pattern: '^[A-Za-z0-9_-]{16,128}$' },
                  relayUrl: { type: 'string', description: 'Required with a room' },
                },
                required: ['room'],
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'As kept, and the church’s address',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { pc: pcRoom, slug: { type: 'string' } },
                },
              },
            },
          },
          '400': error('A malformed room or relay (code invalid_request)'),
          '401': unauthorized,
          '403': error('Not the church PC’s token (code forbidden)'),
        },
      },
    },
    '/sync/churches/{churchId}/devices': {
      get: {
        summary: 'List devices',
        description:
          'Every device of the church, newest first, revoked ones included (never their tokens). Needs users.edit.',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        responses: {
          '200': {
            description: 'The devices',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    devices: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          name: { type: 'string' },
                          userId: { type: 'string', nullable: true },
                          isServer: { type: 'boolean' },
                          createdAt: { type: 'integer' },
                          revokedAt: { type: 'integer', nullable: true },
                          lastSeenAt: {
                            type: 'integer',
                            nullable: true,
                            description: 'Unix seconds it last called the service (to ten minutes)',
                          },
                          expiresAt: {
                            type: 'integer',
                            nullable: true,
                            description: 'Unix seconds its token expires (a Church Hub admin\'s); null: never',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          '401': unauthorized,
          '403': forbidden,
        },
      },
      post: {
        summary: 'Add a device',
        description:
          'Mints a token bound to one of the church’s users (from PUT access); the device writes with that user’s permissions. The token is shown once. Needs users.edit. Made by a device a Church Hub super admin opened, the new device is bound to the same admin and expiry (refused with it, swept with it), named after the admin and written to the admin audit log (add_device_as_admin); 503 when the log isn’t configured.',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  userId: { type: 'string' },
                  name: { type: 'string' },
                },
                required: ['userId', 'name'],
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'The new device, its token, and the church’s address its join link opens',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    deviceId: { type: 'string' },
                    token: {
                      type: 'string',
                      description: 'chs_ + 128 random bits, base64url (older tokens are 256 bits; both work)',
                    },
                    slug: {
                      type: 'string',
                      description:
                        'The church’s address: its page’s slug once named, else one from its PC’s name (given now if it had none). Its join link is <web app>/<slug>/join#t=<token>.',
                    },
                  },
                },
              },
            },
          },
          '400': error(
            'Missing fields, no such user (code unknown_user), or a deactivated one once the church revokes devices with their user (code inactive_user)'
          ),
          '401': unauthorized,
          '403': forbidden,
        },
      },
    },
    '/sync/churches/{churchId}/devices/{deviceId}': {
      delete: {
        summary: 'Revoke a device',
        description:
          'Refuses the device’s writes from now on and rotates the path secret in the same write, since it still knows the old read path. The church server itself cannot be revoked. Needs users.edit.',
        security: [{ deviceToken: [] }],
        parameters: [
          churchId,
          {
            name: 'deviceId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': {
            description: 'Revoked; the new read location',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    { $ref: '#/components/schemas/Location' },
                    {
                      type: 'object',
                      properties: { revoked: { type: 'boolean' } },
                    },
                  ],
                },
              },
            },
          },
          '400': error('The church server’s own device (code server_device)'),
          '401': unauthorized,
          '403': forbidden,
          '404': error('No such active device'),
        },
      },
    },
    '/sync/churches/{churchId}/media': {
      post: {
        summary: 'Publish the church’s media',
        description:
          'The church server only (apps from before uploads were kept in the bucket; newer ones use media/items): every media file its synced data references, in priority order. Files are content-addressed under the church’s secret prefix (media/<sha256>); those already there are listed in media/index.json, which readers fetch with the rest of the church; each missing one gets a presigned PUT (valid 15 minutes, its headers signed), after which the server publishes again. It only adds: files uploaded from other devices and ids deleted from the gallery stay as they are. Limits: SYNC_MEDIA_MAX_FILE_BYTES per file (default 512 MiB) and SYNC_MEDIA_MAX_BYTES per church (default 2 GiB), counted with what the church keeps already; what doesn’t fit is skipped with its reason.',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['items'],
                properties: {
                  items: {
                    type: 'array',
                    maxItems: 10000,
                    items: {
                      type: 'object',
                      required: ['id', 'hash', 'size', 'type'],
                      properties: {
                        id: { type: 'string', description: 'The media id synced rows use (<uuid>.<ext>)' },
                        hash: { type: 'string', description: 'sha256 of the file, hex' },
                        size: { type: 'integer', minimum: 1 },
                        type: {
                          type: 'string',
                          enum: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'What readers find, and what to upload',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    available: { type: 'integer' },
                    uploads: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          hash: { type: 'string' },
                          url: { type: 'string', description: 'Presigned PUT URL' },
                          headers: { type: 'object', additionalProperties: { type: 'string' } },
                        },
                      },
                    },
                    skipped: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          reason: { type: 'string', enum: ['file_too_large', 'church_limit'] },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          '400': error('An invalid item (code invalid_request)'),
          '401': unauthorized,
          '403': error('Not the church server’s token (code forbidden)'),
          '503': notConfigured,
        },
      },
    },
    '/sync/churches/{churchId}/changes': {
      post: {
        summary: 'Write changes',
        description:
          'Authorizes every change against its author’s permissions, with the keys the app checks (songs.*, programs.*, users.*, settings.edit; bookmarks songs.view or bible.view; playlists any active user; a super admin only by a super admin), checks each baseVersion against the central version, then publishes them as one segment (log/<seq>-<nonce>.json.gz) and points head.json at it. All or nothing: 403 lists each refused change and the permission it needs, 409 the current versions. A phone’s changes are its own user’s; the church server names each change’s author (null: the server itself). Changes are checked in order, so a user or role changed earlier in the batch applies to the later ones; a user a change deactivates or removes has every device revoked and the path secret moves. Every 40 segments (SYNC_COMPACT_AFTER) a snapshot is written; head.json keeps listing the latest 200 segments it holds as `history`, so a reader behind it reads only the segments after its seq. A device a Church Hub super admin opened may not give a user a new web sign-in email (403 admin_device).',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  format: {
                    type: 'integer',
                    minimum: 1,
                    description:
                      'The sync format the app writes (docs/sync-format.md); one it doesn’t name is 1.',
                  },
                  changes: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 1000,
                    items: { $ref: '#/components/schemas/Change' },
                  },
                },
                required: ['changes'],
              },
            },
          },
        },
        responses: {
          '200': {
            description:
              'Accepted: the segment’s seq, each row’s new version (= seq) and the current read location',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    { $ref: '#/components/schemas/Location' },
                    {
                      type: 'object',
                      properties: {
                        seq: { type: 'integer' },
                        prevSeq: {
                          type: 'integer',
                          description: 'The church’s seq before this write',
                        },
                        segment: {
                          oneOf: [{ $ref: '#/components/schemas/ObjectRef' }, { type: 'null' }],
                          description:
                            'The log segment written, as head.json lists it; null when the write moved the path (read from the start). Every live stream of the church gets the same as a `changes` event.',
                        },
                        versions: {
                          type: 'array',
                          items: {
                            type: 'object',
                            properties: {
                              type: { type: 'string' },
                              uuid: { type: 'string' },
                              version: { type: 'integer' },
                            },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          '400': error('Invalid changes'),
          '401': unauthorized,
          '403': error(
            'A change the user may not make (code forbidden, rejected: [{ type, uuid, permission }])'
          ),
          '409': error(
            'A row changed first elsewhere (code conflict, conflicts: [{ type, uuid, version }]): pull, merge, send again'
          ),
          '413': error('Body over 8 MB'),
          '426': error(
            'The format is older than the service takes (code update_required): the app keeps its changes and sends them once it is updated'
          ),
          '503': error(
            'Lost the race for the next seq too many times (code busy)'
          ),
        },
      },
    },
    '/sync/churches/{churchId}/compact': {
      post: {
        summary: 'Write a snapshot now',
        description:
          'Writes the whole library at the latest segment as snap/<seq>-<nonce>.json.gz and points head.json at it. Any valid token.',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        responses: {
          '200': {
            description: 'The snapshot’s seq',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { snapshotSeq: { type: 'integer' } },
                },
              },
            },
          },
          '401': unauthorized,
        },
      },
    },
    '/sync/churches/{churchId}/rotate': {
      post: {
        summary: 'Rotate the path secret',
        description:
          'Writes the library as one snapshot under a new secret path, switches to it and deletes everything under the old one. Needs users.edit; never from a device a Church Hub super admin opened (403 admin_device).',
        security: [{ deviceToken: [] }],
        parameters: [churchId],
        responses: {
          '200': {
            description: 'The new read location',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Location' },
              },
            },
          },
          '401': unauthorized,
          '403': forbidden,
        },
      },
    },
    ...sharedScreenMediaOpenApiPaths,
    ...mediaOpenApiPaths,
    ...biblesOpenApiPaths,
    ...ownerOpenApiPaths,
    ...appleOpenApiPaths,
    ...signInOpenApiPaths,
    ...accountOpenApiPaths,
    ...libraryOpenApiPaths,
    ...songLinksOpenApiPaths,
    ...churchProfileOpenApiPaths,
    ...memberOpenApiPaths,
    ...feedbackOpenApiPaths,
    ...adminOpenApiPaths,
    ...cdnOpenApiPaths,
    ...liveOpenApiPaths,
    ...chatOpenApiPaths,
    ...screenLinksOpenApiPaths,
    ...churchVideosOpenApiPaths,
    ...readOpenApiPaths,
    '/sync/openapi.json': {
      get: {
        summary: 'This document',
        responses: { '200': { description: 'OpenAPI 3.1 JSON' } },
      },
    },
    '/sync/docs': {
      get: {
        summary: 'This document, rendered by Scalar',
        responses: { '200': { description: 'HTML' } },
      },
    },
  },
}
