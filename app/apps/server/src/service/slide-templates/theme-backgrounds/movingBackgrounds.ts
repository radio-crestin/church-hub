/** When a moving background is meant to be sung over; `any`: every Sunday. */
export const THEME_SEASONS = [
  'christmas',
  'easter',
  'pentecost',
  'harvest',
  'any',
] as const

export type ThemeSeason = (typeof THEME_SEASONS)[number]

export interface MovingBackground {
  /** Its file: `<name>.mp4`, with `<name>.poster.jpg` shipped in the app. */
  name: string
  season: ThemeSeason
  /** In bytes. */
  size: number
  sha256: string
}

/**
 * The seasons' moving backgrounds (assets/moving-backgrounds, drawn by our
 * own draw.rs there). Too large to ship: only their stills come with the
 * app, and a video is downloaded from the hub when a church chooses it,
 * checked against its sha256.
 */
export const MOVING_BACKGROUNDS: MovingBackground[] = [
  {
    name: 'golden-lights',
    season: 'christmas',
    size: 3073339,
    sha256: 'b8022e76b8c8808d0e4f3fbd9c16e03233fcc60d81af475e0fea0aaa447a9516',
  },
  {
    name: 'winter-night',
    season: 'christmas',
    size: 2922381,
    sha256: '39f8170320b0504423f873d34e9b889844e8329548341bb537b39d38d01f0b66',
  },
  {
    name: 'evergreen',
    season: 'christmas',
    size: 3386248,
    sha256: '88eb9ed1b624d2a5f32def8337d5ccbc53126996fbea238b332932517e8bcc5f',
  },
  {
    name: 'first-light',
    season: 'easter',
    size: 2254066,
    sha256: 'a758ffc2841221f98bb4e90fdbee4162f734411c55999608638b570813b272eb',
  },
  {
    name: 'fresh-morning',
    season: 'easter',
    size: 1992015,
    sha256: 'ebcc135f6f2bfb434bf8f85c0a434aa555e5ac9a7ec64bf8f8327b9fd1bcf9cf',
  },
  {
    name: 'spring-folds',
    season: 'easter',
    size: 3045141,
    sha256: '4cb52760f07497b9cab06a02e00dec1a182a6c4e986a8bcfa1c140e6e54f2fd8',
  },
  {
    name: 'warm-glow',
    season: 'pentecost',
    size: 3512944,
    sha256: '628e8ba24dd0f9efa49117d650e0aba73ab287ddb04410cbee78dab98ae9ee62',
  },
  {
    name: 'flowing-red',
    season: 'pentecost',
    size: 3316937,
    sha256: '18d0fc37bdca84f45b09651f171a714a823af09dba17f21f420314f7148ccc16',
  },
  {
    name: 'warm-wind',
    season: 'pentecost',
    size: 4536773,
    sha256: 'e5aa9547af7492010e3817c981d9d9981808e07a342a905a023d0ed6f9754cae',
  },
  {
    name: 'honey-light',
    season: 'harvest',
    size: 3276512,
    sha256: '405e37414243a53ac506113134251d06600d46633eb81930b692060eeafd2481',
  },
  {
    name: 'golden-folds',
    season: 'harvest',
    size: 3201543,
    sha256: 'c73811fc7c2d694dc9fb47ab287c2728884f9b1c08ec2c6460bcfe9201201aed',
  },
  {
    name: 'amber-dusk',
    season: 'harvest',
    size: 2219645,
    sha256: 'ef6feedaa436a9fce155ad34c5dc56a6dd00ccf941511971b126464d850f7b84',
  },
  {
    name: 'calm-blue',
    season: 'any',
    size: 3278676,
    sha256: '2925fac6c52b87e2db2c5c40ec43355c842ad2c63155594f688c6fba8d6fdea0',
  },
  {
    name: 'soft-teal',
    season: 'any',
    size: 3212442,
    sha256: 'bf37e7e6d8fc809f9d216a629117fee62ee21a9a71ce4709ffde4d2f52b9033e',
  },
  {
    name: 'quiet-violet',
    season: 'any',
    size: 2687115,
    sha256: '83b4a525fb6d60af8002da589e34a35244d416feb17a35d104359c8d9992980b',
  },
  {
    name: 'silver-silk',
    season: 'any',
    size: 3287835,
    sha256: 'b25098ecc8f7a1ed46c7d22388a40fb99b4342a8cb65284b12ba106c73f9c948',
  },
]
