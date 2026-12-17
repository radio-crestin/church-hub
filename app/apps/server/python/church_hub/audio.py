"""Measurements agents need again and again, on numpy arrays (a track's read(), or any WAV):

    from church_hub import audio, data
    x, rate = data.recording("latest").track("Vox").read()
    audio.levels(x)                       # peak, RMS, crest (dBFS / dB)
    audio.lufs(x, rate)                   # integrated loudness (pyloudnorm, BS.1770)
    f, db = audio.spectrum(x, rate)       # Welch spectrum in dB
    audio.bands(f, db)                    # 1/3-octave band levels
    audio.delay(a, b, rate)               # how much later b is than a, and whether its polarity is flipped

Needs numpy and scipy (installed with python_env); lufs needs pyloudnorm.
"""
from __future__ import annotations

from typing import Any

__all__ = ["db", "levels", "lufs", "short_term_lufs", "spectrum", "bands", "delay"]

_TINY = 1e-12


def db(x: Any) -> Any:
    """Amplitude to dB (20·log10), safe at zero."""
    import numpy as np

    return 20 * np.log10(np.maximum(np.abs(x), _TINY))


def levels(x: Any) -> dict:
    """Peak and RMS in dBFS, crest factor in dB, clipped samples (|x| ≥ 0.999)."""
    import numpy as np

    x = np.asarray(x, dtype=np.float64)
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    rms = float(np.sqrt(np.mean(x ** 2))) if x.size else 0.0
    return {
        "peakDbfs": round(float(db(peak)), 2),
        "rmsDbfs": round(float(db(rms)), 2),
        "crestDb": round(float(db(peak) - db(rms)), 2),
        "clippedSamples": int(np.sum(np.abs(x) >= 0.999)),
    }


def lufs(x: Any, rate: int) -> float:
    """Integrated loudness in LUFS (ITU-R BS.1770 via pyloudnorm)."""
    import numpy as np
    import pyloudnorm

    return float(pyloudnorm.Meter(rate).integrated_loudness(np.asarray(x, dtype=np.float64)))


def short_term_lufs(x: Any, rate: int, window_s: float = 3.0, hop_s: float = 1.0):
    """(times in s, short-term LUFS): loudness over time in 3 s windows."""
    import numpy as np
    import pyloudnorm

    meter = pyloudnorm.Meter(rate)
    x = np.asarray(x, dtype=np.float64)
    size, hop = int(window_s * rate), int(hop_s * rate)
    times, values = [], []
    for start in range(0, max(1, len(x) - size + 1), hop):
        times.append(start / rate + window_s / 2)
        values.append(float(meter.integrated_loudness(x[start:start + size])))
    return np.array(times), np.array(values)


def spectrum(x: Any, rate: int, resolution_hz: float = 2.0):
    """(frequencies, level in dB) by Welch's method; resolution_hz sets the segment length."""
    import numpy as np
    from scipy.signal import welch

    x = np.asarray(x, dtype=np.float64)
    nperseg = int(min(len(x), 2 ** np.ceil(np.log2(rate / resolution_hz))))
    f, p = welch(x, rate, nperseg=max(nperseg, 256), scaling="spectrum")
    return f, 10 * np.log10(np.maximum(p, _TINY))


def bands(f: Any, level_db: Any, fraction: int = 3, low: float = 20, high: float = 20000) -> list[dict]:
    """Band levels in dB (power sum) at 1/fraction-octave centres from `low` to `high`."""
    import numpy as np

    f, power = np.asarray(f), 10 ** (np.asarray(level_db) / 10)
    out, centre = [], 1000 * 2 ** (np.round(fraction * np.log2(low / 1000)) / fraction)
    while centre <= high:
        lo, hi = centre * 2 ** (-0.5 / fraction), centre * 2 ** (0.5 / fraction)
        inside = (f >= lo) & (f < hi)
        if inside.any():
            out.append({"hz": round(float(centre), 1), "db": round(float(10 * np.log10(power[inside].sum())), 2)})
        centre *= 2 ** (1 / fraction)
    return out


def delay(a: Any, b: Any, rate: int, max_ms: float = 50.0) -> dict:
    """How much later `b` arrives than `a` (ms, samples) by cross-correlation, and whether `b` is polarity-flipped."""
    import numpy as np
    from scipy.signal import correlate, correlation_lags

    a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
    n = min(len(a), len(b))
    corr = correlate(b[:n], a[:n], mode="full", method="fft")
    lags = correlation_lags(n, n, mode="full")
    keep = np.abs(lags) <= int(max_ms * rate / 1000)
    corr, lags = corr[keep], lags[keep]
    best = int(np.argmax(np.abs(corr)))
    norm = float(np.sqrt(np.sum(a[:n] ** 2) * np.sum(b[:n] ** 2))) or 1.0
    return {
        "samples": int(lags[best]),
        "ms": round(1000 * lags[best] / rate, 3),
        "inverted": bool(corr[best] < 0),
        "correlation": round(float(abs(corr[best]) / norm), 3),
    }
