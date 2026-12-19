"""What each track of a recording needs, from how it sounds (librosa): the checks a mixing engineer makes by ear,
as numbers and suggestions an agent can act on.

    python -m church_hub.mixcheck                    # the latest recording, every track; prints a summary
    python -m church_hub.mixcheck <id> --json        # the whole result as JSON
    python -m church_hub.mixcheck latest --tracks Preacher Keys --start 600 --end 1800
    python -m church_hub.mixcheck --source-file <capture>/mixcheck-source.json --json   # a capture (mix_check)

    from church_hub import mixcheck
    result = mixcheck.check("latest")              # dict; also saved as analysis-mixcheck.json in the recording

Per track:
- role: speech, vocal, instrument, drums, room, return (from its name, else what it is linked to in the room: a source's
  kind, or a mic, which is a voice; else from how it sounds); returns (effects, aux, the solo loop) get levels only;
- level: its loud end and quiet floor (dBFS); "empty" when it never rises clear of its floor (an unused mic that only
  hears noise and stage bleed: mute it);
- tone: spectral centroid, roll-off, flatness, mud (200-500 Hz against 1-4 kHz) and harshness (2-5 kHz against
  0.5-2 kHz); for voices, one EQ cut where its long-term spectrum stands out from natural speech;
- gate: threshold and hold that open for the voice and close in its pauses;
- compressor: attack and release from how fast its notes or syllables rise and how often they come, ratio from its
  dynamic range;
- high-pass: just under the lowest notes a voice really uses (pYIN);
- masking: for each voice, the instrument that covers it most in the bands speech is understood by, the cut to make on
  that instrument and what it changes (simulated).

Suggestions are starting points: apply them with the method (small steps, listen, compare) and the safety rules.
Long recordings are read in blocks (levels over the whole range) and analysed on up to --seconds of each track where
it plays, spread over the range. Needs numpy, scipy, soundfile and librosa (python_env).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import numpy as np

__all__ = ["check", "analyse_track", "summary", "role_of"]

# The long-term spectrum of natural read speech: 1/3-octave band levels, dB relative to the loudest band, the mean of
# four LibriSpeech readers (scripts/research/librosa, OSC-075), and how much readers differ in each band.
SPEECH_BANDS_HZ = [159, 200, 252, 317, 400, 504, 635, 800, 1008, 1270, 1600, 2016, 2540, 3200, 4032, 5080, 6400]
SPEECH_TARGET_DB = [-6.6, -3.6, -3.9, -4.9, -3.7, -1.5, -3.7, -4.5, -7.0, -7.6, -11.0, -13.0, -13.7, -13.0, -15.1, -19.0, -22.1]
SPEECH_SPREAD_DB = [7.3, 2.1, 1.9, 4.9, 2.2, 1.8, 2.9, 4.7, 3.2, 3.5, 2.6, 2.7, 3.4, 4.0, 3.4, 3.9, 5.7]

ROLE_WORDS = {
    # English and Romanian names seen on church desks. Returns first: "Vocal Plate" is an effect, not a singer.
    "return": r"plate|reverb|\bfx\b|\baux\b|spate|return|solo mon|\bmon\b|monitor|test sig|delay|echo",
    "speech": r"preach|pastor|predic|amvon|lectern|pulpit|speech|vorbi|pupitru|\bmc\b|host|announce|anunt|headset|lavalier",
    "vocal": r"vocal|\bvox\b|voce|singer|solist|\bcor\b|choir|\bbv\b|backing|lead\b|cant",
    "drums": r"drum|tob[ae]|kick|snare|\btom|\boh\b|overhead|hi.?hat|cajon|percu",
    "instrument": r"guit|chitar|\bgtr|bass|\bbas\b|keys|piano|pian|org[ae]|organ|synth|clap[ae]|violin|vioar|sax|trump|tromp|flaut|flute|cello|\bdi\b|line|pad",
    "room": r"\bsala\b|room|ambien|\bamb\b|hall|audien|crowd|congreg|aud\b|masura|measur",
}
# How much each band counts for understanding speech (the shape of ANSI S3.5's SII: 1-4 kHz most).
_SII_HZ = [150, 500, 1000, 2000, 3150, 5000, 8000]
_SII_W = [0.2, 0.6, 1.0, 1.4, 1.4, 0.8, 0.3]

N_FFT = 2048
HOP = 512
WINDOW_S = 10.0
LEVEL_S = 0.1
# A source of its own reaches this on an XR18 at sensible gain; bleed into an unused mic stays under it.
EMPTY_BELOW_DBFS = -35.0
HELD_SINGING = 0.65


def role_of(name: str, link: dict | None = None) -> str | None:
    """The role a track's name says, else what it is linked to in the room (a source's kind, e.g. "acoustic guitar";
    a mic: a voice, "mic"), or None."""
    # The link is what the input really is (a track keeps the channel's name, "Vocal Plate / SALA", when the mic is SALA).
    texts = []
    if link and link.get("kind") == "source":
        texts.append(f"{link.get('name', '')} {link.get('detail', '')}")
    elif link and link.get("kind") == "mic":
        low = link.get("name", "").lower()
        # A mic is a voice unless its own name says otherwise (SALA: the room); the track's name may be a shared one.
        return next((role for role, words in ROLE_WORDS.items() if low and role != "return" and re.search(words, low)), "mic")
    texts.append(name)
    for text in texts:
        low = text.lower()
        for role, words in ROLE_WORDS.items():
            if low and re.search(words, low):
                return role
    if link and link.get("kind") == "source":
        return "instrument"
    if link and link.get("kind") == "mic":
        return "mic"
    return None


def _db(x: Any) -> Any:
    return 10 * np.log10(np.maximum(x, 1e-12))


def _levels(file: Path, start_s: float, end_s: float | None) -> tuple[np.ndarray, int, float]:
    """RMS of every 100 ms over the range, dBFS, read in blocks; and the sample rate and where the range starts."""
    import soundfile as sf

    info = sf.info(str(file))
    rate = info.samplerate
    hop = int(rate * LEVEL_S)
    start = int(start_s * rate)
    stop = info.frames if end_s is None else min(info.frames, int(end_s * rate))
    out = []
    for block in sf.blocks(str(file), blocksize=hop * 600, start=start, stop=stop, dtype="float32", always_2d=True):
        mono = block.mean(axis=1)
        n = len(mono) // hop
        if n:
            out.append(_db(np.mean(mono[: n * hop].reshape(n, hop).astype(np.float64) ** 2, axis=1)))
    return (np.concatenate(out) if out else np.array([-120.0])), rate, start / rate


def _windows(levels: np.ndarray, loud: float, seconds: float) -> list[int]:
    """Start indices (in 100 ms steps) of up to seconds/10 windows of 10 s where the track plays, spread over the range."""
    per = int(WINDOW_S / LEVEL_S)
    if len(levels) < per:
        return [0]
    starts = np.arange(0, len(levels) - per + 1, per)
    active = [s for s in starts if np.mean(levels[s:s + per] > loud - 20) > 0.3]
    want = max(1, int(seconds // WINDOW_S))
    if len(active) <= want:
        return [int(s) for s in active] or [int(starts[np.argmax([levels[s:s + per].mean() for s in starts])])]
    pick = np.linspace(0, len(active) - 1, want).round().astype(int)
    return [int(active[i]) for i in pick]


def _read(file: Path, rate: int, t0: float) -> np.ndarray:
    import soundfile as sf

    x, _ = sf.read(str(file), start=int(t0 * rate), stop=int((t0 + WINDOW_S) * rate), dtype="float32", always_2d=True)
    return x.mean(axis=1).astype(np.float32)


def _band_levels(power: np.ndarray, freqs: np.ndarray) -> np.ndarray:
    return np.array([_db(power[(freqs >= c / 2 ** (1 / 6)) & (freqs < c * 2 ** (1 / 6))].sum()) for c in SPEECH_BANDS_HZ])


def _eq_cut(bands: np.ndarray) -> dict | None:
    """Where a voice's long-term spectrum stands out from natural speech by more than speakers differ: one peaking cut."""
    target = np.array(SPEECH_TARGET_DB)
    spread = np.array(SPEECH_SPREAD_DB)
    diff = (bands - bands.max()) - target
    diff = diff - np.median(diff)  # level and overall tilt of this voice don't count, only its bumps
    smooth = np.convolve(diff, np.ones(3) / 3, mode="same")
    excess = smooth - np.maximum(4.0, 1.5 * spread)
    i = int(np.argmax(excess))
    if excess[i] <= 0:
        return None
    gain = float(min(smooth[i], 9.0))
    wide = [k for k in range(len(smooth)) if smooth[k] > gain - 3]
    lo, hi = SPEECH_BANDS_HZ[min(wide)], SPEECH_BANDS_HZ[max(wide)]
    q = SPEECH_BANDS_HZ[i] / max(hi * 2 ** (1 / 6) - lo / 2 ** (1 / 6), 1)
    return {"freqHz": SPEECH_BANDS_HZ[i], "gainDb": -round(gain * 0.75, 1), "q": round(float(np.clip(q, 0.7, 4)), 1),
            "why": f"{gain:.0f} dB more at {SPEECH_BANDS_HZ[i]} Hz than natural speech"}


def _gaps_ms(x: np.ndarray, rate: int, threshold: float) -> list[float]:
    import librosa

    rms = _db(librosa.feature.rms(y=x, frame_length=1024, hop_length=480)[0] ** 2)
    gaps, run = [], 0
    for v in rms > threshold:
        if not v:
            run += 1
        elif run:
            gaps.append(run * 480 / rate * 1000)
            run = 0
    return gaps


def _onsets(x: np.ndarray, rate: int) -> tuple[list[float], list[float]]:
    """Rise times (onset to envelope peak, ms) and gaps between onsets (ms)."""
    import librosa

    env = librosa.onset.onset_strength(y=x, sr=rate, hop_length=HOP)
    onsets = librosa.onset.onset_detect(onset_envelope=env, sr=rate, hop_length=HOP, units="samples")
    k = max(1, int(0.001 * rate))
    amp = np.convolve(np.abs(x), np.ones(k) / k, mode="same")
    rises = [float(np.argmax(amp[o:o + int(0.08 * rate)]) / rate * 1000) for o in onsets if o + 10 < len(amp)]
    gaps = list(np.diff(onsets) / rate * 1000) if len(onsets) > 1 else []
    return rises, gaps


def _pitch_low(x: np.ndarray, rate: int, speech: bool) -> dict | None:
    """The pitch a voice really uses (pYIN, only where this mic is loud: its own voice, not the others' bleed) and a
    high-pass for it. Singing: just under its low notes (5th percentile), so no note thins. Speech: at about 0.7 of
    its median pitch, where engineers put it (the lowest glides carry no words, and rumble and proximity boom go)."""
    import librosa

    y = librosa.resample(x, orig_sr=rate, target_sr=16000)[: 16000 * 60]
    f0, voiced, prob = librosa.pyin(y, fmin=60, fmax=1000, sr=16000, frame_length=1024, hop_length=256)
    level = _db(librosa.feature.rms(y=y, frame_length=1024, hop_length=256)[0] ** 2)[: len(f0)]
    own = level > np.percentile(level, 95) - 15
    sure = f0[voiced & (prob > 0.3) & own]
    if len(sure) < 50:
        return None
    low, median = float(np.percentile(sure, 5)), float(np.median(sure))
    hpf = 0.7 * median if speech else 0.8 * low
    return {"lowestHz": round(low), "lowestNote": librosa.hz_to_note(low), "medianHz": round(median),
            "hpfHz": int(round(hpf, -1)), "hpfRule": "0.7 × median pitch (speech)" if speech else "0.8 × lowest note (singing)"}


def _guess_role(x: np.ndarray, rate: int, flatness: float, held: float, voice_only: bool = False) -> str:
    """For a track whose name says nothing (a person's name): a voice is voiced most of the time it sounds (pYIN); a
    singer holds notes, a speaker glides; the rest is drums when it is hits and noise, else an instrument."""
    import librosa

    y = librosa.resample(x, orig_sr=rate, target_sr=16000)[: 16000 * 20]
    f0, voiced, prob = librosa.pyin(y, fmin=70, fmax=1000, sr=16000, frame_length=1024, hop_length=256)
    level = _db(librosa.feature.rms(y=y, frame_length=1024, hop_length=256)[0] ** 2)
    sounding = level[: len(voiced)] > np.percentile(level, 95) - 25
    voiced_share = float(np.mean(voiced[sounding])) if sounding.any() else 0.0
    if voiced_share > 0.45 or voice_only:
        # Singing holds its notes; speech glides (YIN pitch steady within a third of a semitone: on a service, singers
        # 0.69-0.87, the preacher 0.56).
        return "vocal" if held > HELD_SINGING else "speech"
    env = librosa.onset.onset_strength(y=y, sr=16000)
    hits = len(librosa.onset.onset_detect(onset_envelope=env, sr=16000)) / max(len(y) / 16000, 1)
    return "drums" if hits > 3 and flatness > 0.05 else "instrument"


def analyse_track(file: Path, name: str = "", seconds: float = 120, start_s: float = 0, end_s: float | None = None,
                  role: str | None = None, link: dict | None = None) -> dict:
    """Everything mixcheck says about one WAV (see the module's help)."""
    import librosa

    levels, rate, t_start = _levels(Path(file), start_s, end_s)
    loud, floor = float(np.percentile(levels, 95)), float(np.percentile(levels, 10))
    loudest = float(np.percentile(levels, 99.5))
    out: dict[str, Any] = {"name": name, "file": str(file), "sampleRate": rate,
                           "level": {"loudDbfs": round(loud, 1), "floorDbfs": round(floor, 1), "rangeDb": round(loud - floor, 1),
                                     "loudestDbfs": round(loudest, 1),
                                     "playingPercent": round(float(np.mean(levels > max(floor + 10, loud - 30))) * 100)}}
    findings: list[str] = []
    named = role or role_of(name, link)
    if named == "return":
        # An effect return, aux, the solo loop or a test signal: not a source to mix by its sound.
        out.update(role="return", empty=False, findings=[])
        return out
    if loud < -60:
        out.update(role=named or "unknown", empty=True)
        out["findings"] = [f"silent (loudest {loud:.0f} dBFS): nothing connected, or the channel is unused: mute it"]
        return out
    starts = _windows(levels, loud, seconds)
    x = np.concatenate([_read(Path(file), rate, t_start + s * LEVEL_S) for s in starts])
    out["analysedSeconds"] = round(len(x) / rate, 1)
    out["analysedFrom"] = [round(t_start + s * LEVEL_S) for s in starts]

    S = np.abs(librosa.stft(x, n_fft=N_FFT, hop_length=HOP)) ** 2
    frame_db = _db(S.sum(axis=0))
    act = frame_db > np.percentile(frame_db, 95) - 30
    freqs = librosa.fft_frequencies(sr=rate, n_fft=N_FFT)
    Sa = S[:, act] if act.any() else S
    band = lambda lo, hi: float(Sa[(freqs >= lo) & (freqs < hi)].sum())
    flat = float(np.median(librosa.feature.spectral_flatness(S=np.sqrt(Sa))[0]))
    y16 = librosa.resample(x[: rate * 30], orig_sr=rate, target_sr=16000)
    f0 = librosa.yin(y16, fmin=65, fmax=1000, sr=16000, frame_length=1024, hop_length=256)
    held = float(np.mean(np.abs(np.diff(12 * np.log2(f0))) < 0.3))
    out["tone"] = {
        "centroidHz": round(float(np.median(librosa.feature.spectral_centroid(S=Sa, sr=rate)[0]))),
        "rolloffHz": round(float(np.median(librosa.feature.spectral_rolloff(S=Sa, sr=rate, roll_percent=0.85)[0]))),
        "flatness": round(flat, 3),
        "mudDb": round(float(_db(band(200, 500)) - _db(band(1000, 4000))), 1),
        "harshDb": round(float(_db(band(2000, 5000)) - _db(band(500, 2000))), 1),
        "heldPitchShare": round(held, 2),
    }

    # Empty: quiet, and never clear of its own floor (noise and stage bleed only). A loud steady source (a strummed guitar,
    # a pad) also has a small range, but not at bleed level.
    if loud - floor < 15 and loud < EMPTY_BELOW_DBFS and named != "room":
        out.update(role=named or "unknown", empty=True)
        findings.append(f"empty: its loud end ({loud:.0f} dBFS) is only {loud - floor:.0f} dB over its floor: noise and bleed "
                        "from other sources, nothing of its own; mute it (or check the patch and the mic)")
        out["findings"] = findings
        return out
    out["empty"] = False
    if named in (None, "mic"):
        # A mic with nobody named on it is a voice when it is voiced; anything unnamed is guessed the same way.
        named = _guess_role(x, rate, flat, held, voice_only=named == "mic")
        out["roleGuessed"] = True
    out["role"] = named
    voice = named in ("speech", "vocal")

    if voice:
        bands = _band_levels(Sa.mean(axis=1), freqs)
        # Natural speech is the reference for a speaking voice only: singing has its own presence peak (the singer's
        # formant, 2-4 kHz) that a speech curve would call a fault.
        cut = _eq_cut(bands) if named == "speech" else None
        out["eq"] = {"bandsDb": dict(zip(map(str, SPEECH_BANDS_HZ), np.round(bands - bands.max(), 1).tolist())), "cut": cut}
        if cut:
            findings.append(f"tone: {cut['why']}; try {cut['gainDb']} dB at {cut['freqHz']} Hz, Q {cut['q']}")
        if named == "speech" and out["tone"]["mudDb"] > 9:
            findings.append(f"muddy: low-mids {out['tone']['mudDb']:+.0f} dB over presence (natural speech about +6)")
        if named == "speech" and out["tone"]["harshDb"] > -4:
            findings.append(f"harsh: 2-5 kHz only {-out['tone']['harshDb']:.0f} dB under the mids (natural speech about 10)")
        threshold = floor + min(12.0, (loud - floor) / 2)
        gaps = [g for g in _gaps_ms(x, rate, threshold) if g < 400]
        hold = float(np.percentile(gaps, 90)) if gaps else 100.0
        out["gate"] = {"thresholdDb": round(threshold, 1), "holdMs": int(round(hold, -1)), "rangeDb": -20 if named == "speech" else -12}
        pitch = _pitch_low(x, rate, named == "speech")
        if pitch:
            out["pitch"] = pitch
            findings.append(f"high-pass at about {pitch['hpfHz']} Hz ({pitch['hpfRule']}; median {pitch['medianHz']} Hz, low notes near "
                            f"{pitch['lowestNote']})")

    rises, gaps = _onsets(x, rate)
    # How much its phrases differ in level (what a compressor evens out): half-second levels where it plays, its
    # loud phrases against its quiet ones. Syllables and pauses don't count.
    n_half = len(levels) // 5
    phrases = _db(np.mean((10 ** (levels[: n_half * 5] / 10)).reshape(n_half, 5), axis=1)) if n_half else levels
    sung = phrases[phrases > np.percentile(phrases, 95) - 25]
    rng = float(np.percentile(sung, 90) - np.percentile(sung, 20)) if len(sung) > 10 else 0.0
    peak = float(np.max(np.abs(x)))
    crest = float(20 * np.log10(peak / max(np.sqrt(np.mean(x.astype(np.float64) ** 2)), 1e-9)))
    rise = float(np.median(rises)) if rises else 10.0
    ioi = float(np.median(gaps)) if gaps else 300.0
    if named == "drums":
        attack, release = np.clip(rise * 1.5, 5, 30), np.clip(ioi * 0.6, 50, 400)
    else:
        attack, release = np.clip(rise * 0.5, 1, 15), np.clip(ioi * 0.8, 60, 400)
    ratio = 4.0 if rng > 15 else 3.0 if rng > 10 else 2.0
    out["dynamics"] = {"crestDb": round(crest, 1), "rangeDb": round(rng, 1), "riseMs": round(rise, 1), "onsetGapMs": round(ioi),
                       "onsetsPerS": round(len(rises) / max(len(x) / rate, 1), 2)}
    out["compressor"] = {"attackMs": int(round(attack)), "releaseMs": int(round(release)), "ratio": ratio}
    if named in ("speech", "vocal") and rng > 12:
        findings.append(f"uneven: {rng:.0f} dB between its loud and quiet phrases; compress {ratio:g}:1, attack {attack:.0f} ms, "
                        f"release {release:.0f} ms")
    if named == "drums":
        import librosa as _l

        tempo = float(np.atleast_1d(_l.feature.tempo(y=x, sr=rate, hop_length=HOP))[0])
        out["tempoBpm"] = round(tempo, 1)
    if peak >= 0.999:
        findings.append("clips: lower the preamp gain")
    elif loud < -40:
        findings.append(f"low: its loud end is {loud:.0f} dBFS; about {-18 - loud:.0f} dB more preamp gain would bring it near -18")
    out["findings"] = findings
    out["_window_starts"] = [t_start + s * LEVEL_S for s in starts]
    out["_levels"] = (levels, t_start, loud)
    return out


def _sii_weights(mel_hz: np.ndarray) -> np.ndarray:
    return np.interp(np.log2(mel_hz), np.log2(_SII_HZ), _SII_W)


def _together(a: tuple, b: tuple, count: int = 6) -> list[float]:
    """Start times of up to count 10 s windows where both tracks play (each within 20 dB of its loud end)."""
    (la, ta, loud_a), (lb, tb, loud_b) = a, b
    per = int(WINDOW_S / LEVEL_S)
    shift = int(round((tb - ta) / LEVEL_S))
    n = min(len(la), len(lb) + shift)
    starts = [s for s in range(max(0, shift), n - per + 1, per)
              if np.mean(la[s:s + per] > loud_a - 20) > 0.3 and np.mean(lb[s - shift:s - shift + per] > loud_b - 20) > 0.3]
    if len(starts) > count:
        starts = [starts[i] for i in np.linspace(0, len(starts) - 1, count).round().astype(int)]
    return [ta + s * LEVEL_S for s in starts]


def _masking(voice_file: Path, other_file: Path, rate: int, times: list[float], margin_db: float = 6.0,
             desk: tuple[tuple[dict | None, list[float]], tuple[dict | None, list[float]]] | None = None) -> dict | None:
    """How often the other track comes within margin_db of the voice, per mel band, where the voice speaks; the cut on
    the other track that helps most, and the share after it (simulated). With the desk: both as the main mix got them
    (high-pass, EQ, fader at each window)."""
    import librosa
    import scipy.signal as sig

    if desk:
        (dv, fv), (do, fo) = desk
        v = np.concatenate([_through_desk(_read(voice_file, rate, t), rate, dv, f) for t, f in zip(times, fv)])
        o = np.concatenate([_through_desk(_read(other_file, rate, t), rate, do, f) for t, f in zip(times, fo)])
    else:
        v = np.concatenate([_read(voice_file, rate, t) for t in times])
        o = np.concatenate([_read(other_file, rate, t) for t in times])
    n = min(len(v), len(o))
    if n < rate:
        return None
    v, o = v[:n], o[:n]
    mel_hz = librosa.mel_frequencies(n_mels=66, fmin=40, fmax=min(16000, rate / 2))[1:-1]
    w = _sii_weights(mel_hz)

    def share(masker: np.ndarray) -> tuple[np.ndarray, float]:
        V = _db(librosa.feature.melspectrogram(y=v, sr=rate, n_fft=N_FFT, hop_length=HOP, n_mels=64, fmin=40, fmax=min(16000, rate / 2)))
        M = _db(librosa.feature.melspectrogram(y=masker, sr=rate, n_fft=N_FFT, hop_length=HOP, n_mels=64, fmin=40, fmax=min(16000, rate / 2)))
        total = V.max(axis=0)
        act = total > np.percentile(total, 95) - 30
        present = (V > total[None, :] - 40) & act[None, :]
        masked = (M > V - margin_db) & present
        per = masked.sum(axis=1) / np.maximum(present.sum(axis=1), 1)
        return per, float(np.sum(per * w) / np.sum(w))

    per, before = share(o)
    i = int(np.argmax(per * w))
    f0, gain, q = float(round(mel_hz[i], -1)), -6.0, 1.0
    a = 10 ** (gain / 40)
    w0 = 2 * np.pi * f0 / rate
    alpha = np.sin(w0) / (2 * q)
    b = np.array([1 + alpha * a, -2 * np.cos(w0), 1 - alpha * a])
    den = np.array([1 + alpha / a, -2 * np.cos(w0), 1 - alpha / a])
    _, after = share(sig.lfilter(b / den[0], den / den[0], o).astype(np.float32))
    return {"maskedShare": round(before, 3), "cut": {"freqHz": int(f0), "gainDb": gain, "q": q}, "afterCut": round(after, 3)}


def _scene_values(line: str) -> list[str]:
    """The values of one scene line, quoted names kept whole."""
    return [v.strip('"') for v in re.findall(r'"[^"]*"|\S+', line)]


def _num(v: str) -> float | None:
    """A scene number: "1k39" is 1390, "-54.5" is -54.5."""
    m = re.fullmatch(r"([+-]?\d+)k(\d*)", v)
    if m:
        return float(f"{m.group(1)}.{m.group(2) or 0}") * 1000
    try:
        return float(v)
    except ValueError:
        return None


def _desk(rec: Any) -> dict[int, dict]:
    """Each channel's high-pass, gate, compressor and EQ as the mixer had them when the recording started (its mixer
    timeline's start scene), by channel number; {} when there is none."""
    start = rec.mixer_start()
    if not start:
        return {}
    lines, family = start
    x32 = family == "x32"
    desk: dict[int, dict] = {}
    for line in lines:
        m = re.match(r"^/ch/(\d\d)/(preamp|gate|dyn|eq/\d|eq|mix) (.*)$", line)
        if not m:
            continue
        ch, node, v = int(m.group(1)), m.group(2), _scene_values(m.group(3))
        d = desk.setdefault(ch, {})
        try:
            if node == "preamp":
                # X-Air: rtntrim rtnsw invert hpon hpf; X32: trim invert hpon hpslope hpf.
                on, hz = (v[2], v[4]) if x32 else (v[3], v[4])
                d["hpf"] = {"on": on == "ON", "hz": _num(hz)}
            elif node == "gate":
                d["gate"] = {"on": v[0] == "ON", "mode": v[1], "thresholdDb": _num(v[2]), "rangeDb": _num(v[3]),
                             "attackMs": _num(v[4]), "holdMs": _num(v[5]), "releaseMs": _num(v[6])}
            elif node == "mix":
                d["mix"] = {"on": v[0] == "ON", "faderDb": _num(v[1]) if v[1] not in ("-oo", "-inf") else -90.0}
            elif node == "eq":
                d["eqOn"] = v[0] == "ON"
            elif node == "dyn":
                d["compressor"] = {"on": v[0] == "ON", "mode": v[1], "thresholdDb": _num(v[4]), "ratio": _num(v[5]),
                                   "attackMs": _num(v[8]), "releaseMs": _num(v[10])}
            else:
                d.setdefault("eq", []).append({"type": v[0], "freqHz": _num(v[1]), "gainDb": _num(v[2]), "q": _num(v[3])})
        except IndexError:
            continue
    return desk


def _mix_timeline(rec: Any, desk: dict[int, dict]) -> dict[int, list[tuple[float, bool, float]]]:
    """Each channel's (seconds into the recording, on in the main mix, fader dB) from the start scene and every mute or
    fader move made while recording (its mixer timeline)."""
    timeline = {ch: [(0.0, d.get("mix", {}).get("on", True), d.get("mix", {}).get("faderDb", 0.0) or 0.0)] for ch, d in desk.items()}
    for c in rec.mixer_changes():
        m = re.match(r"^/ch/(\d\d)/mix/(on|fader)$", c.get("address", ""))
        if not m or c.get("t") is None:
            continue
        ch = int(m.group(1))
        t, on, fader = timeline.setdefault(ch, [(0.0, True, 0.0)])[-1]
        if m.group(2) == "on":
            on = str(c.get("new")).upper() in ("ON", "1", "TRUE")
        else:
            value = c.get("new")
            fader = float(value) if isinstance(value, (int, float)) else _num(str(c.get("newDisplay", "0")).replace("dB", "").strip()) or 0.0
        timeline[ch].append((c["t"] / 1000, on, fader))
    return timeline


def _mix_at(timeline: list[tuple[float, bool, float]] | None, t0: float, t1: float) -> tuple[bool, float]:
    """On for the whole of t0..t1, and the fader at t0."""
    if not timeline:
        return True, 0.0
    state = [e for e in timeline if e[0] <= t0][-1:] or timeline[:1]
    during = [e for e in timeline if t0 < e[0] < t1]
    return state[0][1] and all(e[1] for e in during), state[0][2]


def _biquad(kind: str, f0: float, gain_db: float, q: float, rate: int) -> tuple[np.ndarray, np.ndarray]:
    """RBJ cookbook filters: the desk's EQ band types (PEQ and VEQ peaking, LShv/HShv shelves, LCut/HCut)."""
    a = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * min(f0, rate * 0.45) / rate
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / (2 * max(q, 0.1))
    if kind in ("LCut", "HCut"):
        sign = 1 if kind == "LCut" else -1
        b = np.array([(1 + sign * cw) / 2, -sign * (1 + sign * cw), (1 + sign * cw) / 2])
        den = np.array([1 + alpha, -2 * cw, 1 - alpha])
    elif kind in ("LShv", "HShv"):
        sq = 2 * np.sqrt(a) * alpha
        if kind == "LShv":
            b = a * np.array([(a + 1) - (a - 1) * cw + sq, 2 * ((a - 1) - (a + 1) * cw), (a + 1) - (a - 1) * cw - sq])
            den = np.array([(a + 1) + (a - 1) * cw + sq, -2 * ((a - 1) + (a + 1) * cw), (a + 1) + (a - 1) * cw - sq])
        else:
            b = a * np.array([(a + 1) + (a - 1) * cw + sq, -2 * ((a - 1) + (a + 1) * cw), (a + 1) + (a - 1) * cw - sq])
            den = np.array([(a + 1) - (a - 1) * cw + sq, 2 * ((a - 1) - (a + 1) * cw), (a + 1) - (a - 1) * cw - sq])
    else:
        b = np.array([1 + alpha * a, -2 * cw, 1 - alpha * a])
        den = np.array([1 + alpha / a, -2 * cw, 1 - alpha / a])
    return b / den[0], den / den[0]


def _through_desk(x: np.ndarray, rate: int, d: dict | None, fader_db: float) -> np.ndarray:
    """What the main mix got from this input: the channel's high-pass (12 dB/octave), its EQ and its fader (the gate
    and compressor are left out)."""
    import scipy.signal as sig

    if not d:
        return x
    y = x.astype(np.float64)
    hpf = d.get("hpf") or {}
    if hpf.get("on") and hpf.get("hz"):
        b, a = sig.butter(2, hpf["hz"], btype="highpass", fs=rate)
        y = sig.lfilter(b, a, y)
    if d.get("eqOn", True):
        for band in d.get("eq", []):
            if band.get("freqHz") and band.get("gainDb") is not None and (band["gainDb"] != 0 or band["type"] in ("LCut", "HCut")):
                b, a = _biquad(band["type"], band["freqHz"], band["gainDb"], band.get("q") or 0.7, rate)
                y = sig.lfilter(b, a, y)
    return (y * 10 ** (fader_db / 20)).astype(np.float32)


def _against_desk(r: dict, d: dict) -> list[str]:
    """Where the desk's settings and what the track needs disagree, in words. The tracks are the inputs as the
    preamps gave them (before the channel's filter, gate and compressor), so their levels compare with the desk's."""
    out: list[str] = []
    if r.get("empty") or r.get("role") in ("return", None):
        return out
    hpf, pitch = d.get("hpf"), r.get("pitch")
    if hpf and pitch and hpf.get("hz"):
        if r.get("role") == "speech":
            if not hpf["on"]:
                out.append(f"desk high-pass is off: turn it on at about {pitch['hpfHz']} Hz")
            elif abs(hpf["hz"] - pitch["hpfHz"]) > 0.25 * pitch["hpfHz"]:
                out.append(f"desk high-pass at {hpf['hz']:.0f} Hz; for this voice (median {pitch['medianHz']} Hz) about {pitch['hpfHz']} Hz")
        elif hpf["on"] and hpf["hz"] > pitch["lowestHz"] * 0.95:
            out.append(f"desk high-pass at {hpf['hz']:.0f} Hz cuts into the lowest notes used ({pitch['lowestNote']}, {pitch['lowestHz']} Hz): "
                       f"lower it to about {pitch['hpfHz']} Hz")
        elif not hpf["on"]:
            out.append(f"desk high-pass is off: turn it on at about {pitch['hpfHz']} Hz (lowest notes {pitch['lowestNote']})")
        elif hpf["hz"] < pitch["hpfHz"] * 0.6:
            out.append(f"desk high-pass at {hpf['hz']:.0f} Hz is well under the voice ({pitch['lowestNote']}): {pitch['hpfHz']} Hz would remove more rumble")
    comp, loud = d.get("compressor"), r["level"]["loudDbfs"]
    if comp and comp.get("on") and comp.get("thresholdDb") is not None:
        over = loud - comp["thresholdDb"]
        acts = r.get("_over_share", {}).get(comp["thresholdDb"])
        if r["level"].get("loudestDbfs", loud) < comp["thresholdDb"] or (acts is not None and acts < 0.02):
            out.append(f"desk compressor hardly ever acts: its threshold ({comp['thresholdDb']:g} dB) is above all but "
                       f"{(acts or 0) * 100:.1f} % of the time it plays (loud phrases {loud:.0f} dBFS, loudest {r['level'].get('loudestDbfs', loud):.0f}); "
                       f"about {loud - 6:.0f} dB gives 2-3 dB of reduction on the loud phrases")
        elif comp.get("ratio") and over * (1 - 1 / comp["ratio"]) > 10:
            out.append(f"desk compressor takes about {over * (1 - 1 / comp['ratio']):.0f} dB off the loud phrases (threshold {comp['thresholdDb']:g} dB, "
                       f"{comp['ratio']:g}:1): heavy; raise the threshold a few dB if it sounds squashed")
    gate, mine = d.get("gate"), r.get("gate")
    if gate and gate.get("on") and mine and gate.get("thresholdDb") is not None:
        if gate["thresholdDb"] > loud - 6:
            out.append(f"desk gate ({gate['mode']}) threshold {gate['thresholdDb']:g} dB is within 6 dB of the loud phrases ({loud:.0f} dBFS): "
                       f"it closes on soft words; about {mine['thresholdDb']:.0f} dB opens for the voice and still closes in the pauses")
    return out


def check(recording: str = "latest", tracks: list[str] | None = None, seconds: float = 120, start_s: float = 0,
          end_s: float | None = None, masking: bool = True, save: bool = True, progress: bool = False,
          source_file: str | None = None) -> dict:
    """Runs mixcheck on a recording (see the module's help); saves analysis-mixcheck.json in it unless save=False.
    source_file: a capture instead (mix_check writes it), in recording_files' shape."""
    from . import data

    rec = data.from_source_file(source_file) if source_file else data.recording(recording)
    chosen = [rec.track(t) for t in tracks] if tracks else rec.tracks
    results = []
    for t in chosen:
        if progress:
            print(f"  {t.name or t.index}…", file=sys.stderr, flush=True)
        if not Path(t.file).exists():
            results.append({"name": t.name, "channel": t.channel, "index": t.index, "error": "file missing"})
            continue
        r = analyse_track(Path(t.file), t.name, seconds, start_s, end_s, link=t.link)
        r.update(channel=t.channel, index=t.index)
        # Before the channel's filter and EQ: an X32 records its inputs off the card; an X Air send at tap AIN or IN.
        r["_before_desk"] = t.tap in ("AIN", "IN") if rec.mixer_type == "xair" else rec.mixer_type == "x32"
        results.append(r)

    desk = _desk(rec)
    timeline = _mix_timeline(rec, desk) if desk else {}
    for r in results:
        # A track taken before the channel's processing goes through the desk's filter and EQ for masking; one
        # taken after it (an X Air send at PREEQ or later) already has them.
        r["_pre"] = r.get("channel") in desk and r.get("_before_desk", False)
    pairs = []
    if masking:
        voices = [r for r in results if r.get("role") in ("speech", "vocal") and not r.get("empty") and "error" not in r]
        others = [r for r in results if r.get("role") in ("instrument", "drums") and not r.get("empty") and "error" not in r]
        for v in voices:
            if progress:
                print(f"  masking on {v['name']}…", file=sys.stderr, flush=True)
            best = None
            for o in others:
                if o["sampleRate"] != v["sampleRate"]:
                    continue
                times = _together(v["_levels"], o["_levels"], count=40)
                with_desk = None
                if desk and v.get("channel") in timeline and o.get("channel") in timeline:
                    # Only where both were on in the main mix: a muted voice is not masked.
                    states = [(t, _mix_at(timeline[v["channel"]], t, t + WINDOW_S), _mix_at(timeline[o["channel"]], t, t + WINDOW_S)) for t in times]
                    states = [(t, sv[1], so[1]) for t, sv, so in states if sv[0] and so[0]][:6]
                    times = [t for t, _, _ in states]
                    if v.get("_pre") and o.get("_pre"):
                        with_desk = ((desk.get(v["channel"]), [f for _, f, _ in states]), (desk.get(o["channel"]), [f for _, _, f in states]))
                else:
                    times = times[:6]
                if not times:
                    continue
                m = _masking(Path(v["file"]), Path(o["file"]), v["sampleRate"], times, desk=with_desk)
                if m:
                    m["throughDesk"] = with_desk is not None
                if m and (best is None or m["maskedShare"] > best["maskedShare"]):
                    best = {"voice": v["name"], "masker": o["name"], "maskerChannel": o.get("channel"), "seconds": len(times) * WINDOW_S, **m}
            if best:
                best["significant"] = best["maskedShare"] > 0.25
                pairs.append(best)
            if best and best["significant"]:
                v["findings"].append(f"masked by {best['masker']}: it covers {best['maskedShare'] * 100:.0f} % of the speech bands; "
                                     f"{best['cut']['gainDb']:g} dB at {best['cut']['freqHz']} Hz on {best['masker']} → "
                                     f"{best['afterCut'] * 100:.0f} %")
    for r in results:
        if desk and r.get("channel") in desk and "error" not in r:
            r["desk"] = desk[r["channel"]]
            comp = r["desk"].get("compressor") or {}
            if "_levels" in r and comp.get("thresholdDb") is not None:
                lv = r["_levels"][0]
                playing = lv[lv > max(r["level"]["floorDbfs"] + 10, r["level"]["loudDbfs"] - 30)]
                if len(playing):
                    r["_over_share"] = {comp["thresholdDb"]: float(np.mean(playing > comp["thresholdDb"]))}
            r["findings"].extend(_against_desk(r, r["desk"]))
        for key in ("_window_starts", "_levels", "_over_share", "_pre", "_before_desk"):
            r.pop(key, None)
    result = {"recording": rec.id, "name": rec.name, "range": {"startS": start_s, "endS": end_s}, "tracks": results, "masking": pairs,
              "note": "Suggestions are starting points: apply them in small steps, listen, compare (method and safety rules)."}
    if save:
        (rec.dir / "analysis-mixcheck.json").write_text(json.dumps(result, indent=2))
        result["saved"] = str(rec.dir / "analysis-mixcheck.json")
    return result


def summary(result: dict) -> str:
    """The result in lines an engineer reads."""
    lines = [f"mixcheck: {result['name']} ({result['recording']})"]
    for r in result["tracks"]:
        if "error" in r:
            lines.append(f"- {r['name']}: {r['error']}")
            continue
        lv = r["level"]
        head = f"- ch {r.get('channel')} {r['name']} [{r.get('role')}{'?' if r.get('roleGuessed') else ''}] loud {lv['loudDbfs']} / floor {lv['floorDbfs']} dBFS"
        if "tone" in r:
            head += f", centroid {r['tone']['centroidHz']} Hz, mud {r['tone']['mudDb']:+} dB"
        lines.append(head)
        if "gate" in r:
            lines.append(f"    gate {r['gate']['thresholdDb']} dB, hold {r['gate']['holdMs']} ms; compressor {r['compressor']['ratio']:g}:1 "
                         f"{r['compressor']['attackMs']}/{r['compressor']['releaseMs']} ms")
        for f in r.get("findings", []):
            lines.append(f"    • {f}")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(prog="python -m church_hub.mixcheck", description=__doc__.split("\n\n")[0])
    p.add_argument("recording", nargs="?", default="latest")
    p.add_argument("--tracks", nargs="*", help="names or channel numbers (default: all)")
    p.add_argument("--seconds", type=float, default=120, help="seconds analysed per track, where it plays (default 120)")
    p.add_argument("--start", type=float, default=0, help="from this second of the recording")
    p.add_argument("--end", type=float, default=None, help="to this second")
    p.add_argument("--source-file", help="a capture to check instead, as the mix_check tool writes it")
    p.add_argument("--no-masking", action="store_true")
    p.add_argument("--no-save", action="store_true")
    p.add_argument("--json", action="store_true", help="print the whole result as JSON")
    a = p.parse_args(argv)
    tracks = [int(t) if t.isdigit() else t for t in a.tracks] if a.tracks else None
    result = check(a.recording, tracks, a.seconds, a.start, a.end, not a.no_masking, not a.no_save, progress=True,
                   source_file=a.source_file)
    print(json.dumps(result, indent=2) if a.json else summary(result))


if __name__ == "__main__":
    main()
