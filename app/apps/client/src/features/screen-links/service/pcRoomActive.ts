import { roomAnnounced } from '~/features/remote-access'

/** Whether the church PC's room is open on the relay (the PC is on). */
export async function pcRoomActive(relay: string, pcRoom: string) {
  return (await roomAnnounced(relay, pcRoom)) === true
}
