/** STUN candidates come in well under this; past it the SDP goes as is. */
const GATHER_MS = 1500
/** After the first candidate of the farthest kind, for its siblings. */
const SETTLE_MS = 200

/**
 * Resolves once the connection gathered its ICE candidates, or once the
 * farthest kind its servers give showed up (a TURN relay, else a STUN
 * reflexive one) plus a moment for its siblings: gathering itself often
 * runs on waiting for servers or interfaces that never answer. 1.5 s at most.
 */
export function iceGathered(pc: RTCPeerConnection) {
  return new Promise<void>((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve()
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') resolve()
    })
    const farthest = farthestCandidateType(pc)
    let settling = false
    pc.addEventListener('icecandidate', ({ candidate }) => {
      if (settling || !farthest || typeOf(candidate) !== farthest) return
      settling = true
      setTimeout(resolve, SETTLE_MS)
    })
    setTimeout(resolve, GATHER_MS)
  })
}

function farthestCandidateType(pc: RTCPeerConnection) {
  const urls = (pc.getConfiguration().iceServers ?? []).flatMap((server) =>
    typeof server.urls === 'string' ? [server.urls] : server.urls,
  )
  if (urls.some((url) => /^turns?:/.test(url))) return 'relay'
  if (urls.some((url) => url.startsWith('stun:'))) return 'srflx'
  return null
}

/** `candidate.type`, read from its SDP line where the WebView lacks it. */
function typeOf(candidate: RTCIceCandidate | null) {
  if (!candidate) return null
  return candidate.type ?? / typ (\w+)/.exec(candidate.candidate)?.[1] ?? null
}
