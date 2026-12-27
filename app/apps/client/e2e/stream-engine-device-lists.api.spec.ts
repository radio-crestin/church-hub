import { expect, test } from '@playwright/test'

import { isSameCamera } from '../../server/src/service/livestream/stream-engine/capture-problem/isSameCamera'
import { reasonOfFailure } from '../../server/src/service/livestream/stream-engine/capture-problem/reasonOfFailure'
import { parseAvfoundationDevices } from '../../server/src/service/livestream/stream-engine/devices/parseAvfoundationDevices'
import { parseDeviceSources } from '../../server/src/service/livestream/stream-engine/devices/parseDeviceSources'
import { parseDshowDevices } from '../../server/src/service/livestream/stream-engine/devices/parseDshowDevices'

/**
 * The Camera source lists the cameras and microphones as FFmpeg prints them
 * on each OS; the suite runs on one OS at a time, so each list is checked
 * here on FFmpeg's own output. So are its words for a device that won't open.
 */

test('the Camera source lists the devices FFmpeg prints on macOS, Windows and Linux', async () => {
  await test.step('macOS: AVFoundation lists cameras by unique id, without the screens', async () => {
    const output = `[AVFoundation indev @ 0x139e082e0] AVFoundation video devices:
[AVFoundation indev @ 0x139e082e0] [0] MacBook Pro Camera  [uid:6C707041-05AC-0011-0008-000000000001]
[AVFoundation indev @ 0x139e082e0] [1] OBS Virtual Camera
[AVFoundation indev @ 0x139e082e0] [2] Cam Link 4K: Main  [uid:0x1100000fd90066]
[AVFoundation indev @ 0x139e082e0] [3] Cam Link 4K: Main  [uid:0x1200000fd90066]
[AVFoundation indev @ 0x139e082e0] [4] Capture screen 0
[AVFoundation indev @ 0x139e082e0] AVFoundation audio devices:
[AVFoundation indev @ 0x139e082e0] [0] BlackHole 2ch  [uid:BlackHole2ch_UID]
[AVFoundation indev @ 0x139e082e0] [1] MacBook Pro Microphone  [uid:BuiltInMicrophoneDevice]
[in#0 @ 0x139e07f40] Error opening input: Input/output error`
    expect(parseAvfoundationDevices(output)).toEqual({
      video: [
        {
          id: 'uid:6C707041-05AC-0011-0008-000000000001',
          name: 'MacBook Pro Camera',
        },
        { id: 'index:1', name: 'OBS Virtual Camera' },
        { id: 'uid:0x1100000fd90066', name: 'Cam Link 4K: Main' },
        { id: 'uid:0x1200000fd90066', name: 'Cam Link 4K: Main' },
      ],
      audio: [
        { id: 'uid:BlackHole2ch_UID', name: 'BlackHole 2ch' },
        { id: 'uid:BuiltInMicrophoneDevice', name: 'MacBook Pro Microphone' },
      ],
    })
  })

  await test.step('Windows: DirectShow lists devices by alternative name, a capture card in both', async () => {
    const output = `[dshow @ 0000020e8c5e3a40] "Integrated Camera" (video)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_pnp_\\\\?\\usb#vid_04f2&pid_b6d9&mi_00#6&2a4bd2e0&0&0000#{65e8773d-8f56-11d0-a3b9-00a0c9223196}\\global"
[dshow @ 0000020e8c5e3a40] "USB Capture HDMI" (audio, video)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_pnp_\\\\?\\usb#vid_2935&pid_0001#1"
[dshow @ 0000020e8c5e3a40] "USB Capture HDMI" (audio, video)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_pnp_\\\\?\\usb#vid_2935&pid_0001#2"
[dshow @ 0000020e8c5e3a40] "Microphone Array (Realtek(R) Audio)" (audio)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_cm_{33D9A762-90C8-11D0-BD43-00A0C911CE86}\\wave_{2E6C1A2B}"
[dshow @ 0000020e8c5e3a40] "Virtual Mic" (audio)
[in#0 @ 0000020e8c5e2f00] Error opening input: Immediate exit requested`
    const card = (n: number) => ({
      id: `@device_pnp_\\\\?\\usb#vid_2935&pid_0001#${n}`,
      name: 'USB Capture HDMI',
    })
    expect(parseDshowDevices(output)).toEqual({
      video: [
        {
          id: '@device_pnp_\\\\?\\usb#vid_04f2&pid_b6d9&mi_00#6&2a4bd2e0&0&0000#{65e8773d-8f56-11d0-a3b9-00a0c9223196}\\global',
          name: 'Integrated Camera',
        },
        card(1),
        card(2),
      ],
      audio: [
        card(1),
        card(2),
        {
          id: '@device_cm_{33D9A762-90C8-11D0-BD43-00A0C911CE86}\\wave_{2E6C1A2B}',
          name: 'Microphone Array (Realtek(R) Audio)',
        },
        { id: 'Virtual Mic', name: 'Virtual Mic' },
      ],
    })
  })

  await test.step('Linux: V4L2 and PulseAudio sources, the default first, no monitors', async () => {
    const cameras = `Auto-detected sources for video4linux2,v4l2:
  /dev/video0 [Integrated Camera: Integrated C] (video)
  /dev/video2 [USB Video: USB Video] (video)
`
    const microphones = `Auto-detected sources for pulse:
  alsa_output.pci-0000_00_1f.3.analog-stereo.monitor [Monitor of Built-in Audio Analog Stereo] (audio)
  alsa_input.usb-Focusrite_Scarlett_2i2-00.analog-stereo [Scarlett 2i2 USB Analog Stereo] (audio)
* alsa_input.pci-0000_00_1f.3.analog-stereo [Built-in Audio Analog Stereo] (audio)
`
    expect(parseDeviceSources(cameras)).toEqual([
      { id: '/dev/video0', name: 'Integrated Camera: Integrated C' },
      { id: '/dev/video2', name: 'USB Video: USB Video' },
    ])
    expect(parseDeviceSources(microphones)).toEqual([
      {
        id: 'alsa_input.pci-0000_00_1f.3.analog-stereo',
        name: 'Built-in Audio Analog Stereo',
      },
      {
        id: 'alsa_input.usb-Focusrite_Scarlett_2i2-00.analog-stereo',
        name: 'Scarlett 2i2 USB Analog Stereo',
      },
    ])
  })
})

test('why a device does not open is read from the words FFmpeg has for it on each OS', async () => {
  const words = {
    busy: [
      '[dshow @ 000001] Could not run graph (sometimes caused by a device already in use by other application)',
      '[video4linux2,v4l2 @ 0x1] ioctl(VIDIOC_STREAMON): Device or resource busy',
    ],
    missing: [
      '[dshow @ 000001] Could not find video device with name [@device_pnp_x] among source devices of type video.',
      '[AVFoundation indev @ 0x1] Video device not found',
      '[video4linux2,v4l2 @ 0x1] Cannot open video device /dev/video0: No such file or directory',
    ],
    denied: [
      '[AVFoundation indev @ 0x1] Failed to create AV capture input device: Cannot use FaceTime HD Camera',
      '[video4linux2,v4l2 @ 0x1] Cannot open video device /dev/video0: Permission denied',
    ],
    failed: ['[in#0 @ 0x1] Error opening input: I/O error'],
  }
  for (const [reason, logs] of Object.entries(words)) {
    for (const log of logs) expect(reasonOfFailure(log), log).toBe(reason)
  }
})

test('the camera OBS has open is known by its id on each OS', async () => {
  const camLink = String.raw`@device_pnp_\\?\usb#vid_0fd9&pid_0066&mi_00#7&1a2b&0&0000#{65e8773d-8f56-11d0-a3b9-00a0c9223196}\global`
  const inObs = (serial: string) =>
    String.raw`Cam Link 4K:\\?\usb#22vid_0fd9&pid_0066&mi_00#22${serial}#22{65E8773D-8F56-11D0-A3B9-00A0C9223196}\global`
  expect(isSameCamera(camLink, inObs('7&1a2b&0&0000'))).toBe(true)
  // Another card of the same model.
  expect(isSameCamera(camLink, inObs('7&9f9f&0&0000'))).toBe(false)
  expect(isSameCamera('uid:0x1100000fd90066', '0x1100000fd90066')).toBe(true)
  expect(isSameCamera('/dev/video0', '/dev/video0')).toBe(true)
  expect(isSameCamera('/dev/video0', '/dev/video2')).toBe(false)
})
