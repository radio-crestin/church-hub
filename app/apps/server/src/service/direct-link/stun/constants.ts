/** Every STUN message carries it in its header (RFC 8489). */
export const STUN_COOKIE = 0x2112a442
export const STUN_HEADER_BYTES = 20

export const STUN_BINDING_REQUEST = 0x0001
export const STUN_BINDING_SUCCESS = 0x0101

export const STUN_USERNAME = 0x0006
export const STUN_MESSAGE_INTEGRITY = 0x0008
export const STUN_XOR_MAPPED_ADDRESS = 0x0020
export const STUN_PRIORITY = 0x0024
export const STUN_USE_CANDIDATE = 0x0025
export const STUN_FINGERPRINT = 0x8028
export const STUN_ICE_CONTROLLING = 0x802a
