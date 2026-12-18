# Compares two recordings of a monitor stream and says where they differ: what the audio process
# encoded (CHURCH_HUB_MONITOR_RECORD writes monitor-<id>-input.wav) against what a listener played
# (a recording of its output at 48 kHz). Open it when a listener hears something the console didn't
# send (docs/monitor-audio.md).
#
#   uv run --with numpy python3 scripts/monitor-compare.py <reference.wav> <played.wav> [--skip 2]
#
# Opus alone matches music at about 20-30 dB per 5 ms; much lower, or faults, is the network or
# the player.
#
# Each 5 ms window of the played file is lined up with the reference (found once, then followed
# within ±4 frames, so a jitter buffer skipping back is followed) and is a fault when it lost
# loudness (over 6 dB: a dropout), has a corner far sharper than the reference's (over 12 dB: a
# click or a jump), or matches no place near it (under 3 dB: a skip or a repeat).
import argparse
import wave

import numpy as np

RATE = 48000
WINDOW = RATE // 200


def read(path):
    w = wave.open(path)
    if w.getframerate() != RATE:
        raise SystemExit(f"{path}: {w.getframerate()} Hz, needs {RATE}")
    width, channels = w.getsampwidth(), w.getnchannels()
    raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.uint8)
    if width == 3:
        b = raw.reshape(-1, 3).astype(np.int32)
        x = (((b[:, 0] << 8) | (b[:, 1] << 16) | (b[:, 2] << 24)) >> 8) / 8388608.0
    elif width == 2:
        x = np.frombuffer(raw.tobytes(), dtype=np.int16) / 32768.0
    else:
        raise SystemExit(f"{path}: {8 * width}-bit, needs 16 or 24")
    return x.reshape(-1, channels)


def same_channels(a, b):
    """Both stereo, or both mono when one is (a bus may be mono; a device plays it on both sides)."""
    if a.shape[1] == b.shape[1]:
        return a, b
    return a.mean(axis=1, keepdims=True), b.mean(axis=1, keepdims=True)


def start_offset(reference, played, at, probe):
    """Where `played[at:at+probe]` sits in `reference` (cross-correlation over all of it)."""
    p = played[at:at + probe].mean(axis=1)
    r = reference.mean(axis=1)
    n = 1 << int(np.ceil(np.log2(len(r) + len(p))))
    xc = np.fft.irfft(np.fft.rfft(r, n) * np.conj(np.fft.rfft(p, n)), n)[: len(r) - len(p)]
    return int(np.argmax(xc))


def compare(reference, played, skip_s):
    start = int(skip_s * RATE)
    src = start_offset(reference, played, start, RATE)
    delay = start - src  # played frame = reference frame + delay
    err = lambda d, at: float(((reference[at - d:at - d + WINDOW] - played[at:at + WINDOW]) ** 2).sum())

    def best(candidates, at):
        ok = [d for d in candidates if 0 <= at - d and at - d + WINDOW <= len(reference)]
        return min(ok, key=lambda d: err(d, at)) if ok else None

    faults, ratios, exact, at, moves = [], [], 0, start, []
    while at + WINDOW <= len(played):
        d = best(range(delay - 4, delay + 5), at)
        if d is None:
            break
        r = reference[at - d:at - d + WINDOW]
        energy = float((r ** 2).sum())
        snr = 10 * np.log10(energy / max(err(d, at), 1e-12)) if energy > 0 else 99.0
        if snr < 10:
            wide = best(range(delay - RATE // 100, delay + RATE // 100 + 1), at)
            if wide is not None:
                d = wide
                r = reference[at - d:at - d + WINDOW]
                snr = 10 * np.log10(energy / max(err(d, at), 1e-12)) if energy > 0 else 99.0
        if d != delay:
            moves.append(d - delay)
        delay = d
        p = played[at:at + WINDOW]
        if energy > 1e-3:
            ratios.append(snr)
            exact += snr > 90
            corner = lambda x: float(np.abs(x[:-2] - 2 * x[1:-1] + x[2:]).max())
            rr, pp = reference[at - d - 2:at - d + WINDOW], played[at - 2:at + WINDOW]
            lost = 10 * np.log10(energy / max(float((p ** 2).sum()), 1e-12))
            sharper = 20 * np.log10(max(corner(pp), 1e-9) / max(corner(rr), 1e-6))
            why = [w for w, bad in (("dropout", lost > 6), ("click", sharper > 12), ("skip", snr < 3)) if bad]
            if why:
                faults.append((at / RATE, "+".join(why), round(snr, 1)))
        at += WINDOW
    return src, ratios, exact, faults, moves


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("reference")
    args.add_argument("played")
    args.add_argument("--skip", type=float, default=2.0, help="seconds of the played file to skip (start-up)")
    a = args.parse_args()
    reference, played = same_channels(read(a.reference), read(a.played))
    src, ratios, exact, faults, moves = compare(reference, played, a.skip)
    seconds = len(ratios) * WINDOW / RATE
    print(f"played {a.skip:.1f} s = reference {src / RATE:.3f} s; {seconds:.1f} s of sound compared")
    if not ratios:
        raise SystemExit("nothing loud enough to compare")
    print(f"match per 5 ms: median {np.median(ratios):.1f} dB, 5th percentile {np.percentile(ratios, 5):.1f} dB; "
          f"sample for sample: {100 * exact / len(ratios):.0f} %")
    drift = sum(moves)
    print(f"timeline: {len(moves)} moves, {drift:+d} frames in all ({1e6 * drift / max(len(played), 1):+.0f} ppm)")
    print(f"faults: {len(faults)}")
    for t, why, snr in faults[:40]:
        print(f"  {t:8.3f} s  {why:<14} match {snr} dB")


if __name__ == "__main__":
    main()
